const { generateHash } = require("../../../utils/hash");

const {
  ensureTable,
  getTableRowsNormalized,
  addRows,
  updateRowByIndex
} = require("../../excel/graphService");

const {
  queryQuickBooks,
  createEntity,
  updateEntity
} = require("../../qbo/qboApiService");

const TABLE = "Vendors";

const COLUMNS = [
  "ID",
  "DisplayName",
  "CompanyName",
  "Email",
  "Phone",
  "Hash",
  "qb_modified_at"
];

/*
========================================
HASH
========================================
*/
function buildHash(obj) {
  return generateHash([
    obj.DisplayName || "",
    obj.CompanyName || "",
    obj.Email || "",
    obj.Phone || ""
  ]);
}

/*
========================================
SAFE DATE
========================================
*/
function toMillis(value) {
  if (!value) return null;
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? null : ms;
}

/*
========================================
MAP QBO → FLAT
========================================
*/
function mapQbo(v) {
  return {
    ID: String(v.Id || ""),
    DisplayName: v.DisplayName || "",
    CompanyName: v.CompanyName || "",
    Email: v.PrimaryEmailAddr?.Address || "",
    Phone: v.PrimaryPhone?.FreeFormNumber || "",
    SyncToken: v.SyncToken || "",
    QbModifiedAt: v.MetaData?.LastUpdatedTime || ""
  };
}

/*
========================================
MAP EXCEL ROW
========================================
*/
function mapExcel(row) {
  const v = row.values || [];

  return {
    rowIndex: row.index,
    ID: String(v[0] || ""),
    DisplayName: v[1] || "",
    CompanyName: v[2] || "",
    Email: v[3] || "",
    Phone: v[4] || "",
    Hash: v[5] || "",
    qb_modified_at: v[6] || ""
  };
}

/*
========================================
TO EXCEL ROW
========================================
*/
function toRow(obj) {
  const row = [
    String(obj.ID || ""),
    obj.DisplayName || "",
    obj.CompanyName || "",
    obj.Email || "",
    obj.Phone || "",
    buildHash(obj),
    obj.QbModifiedAt || obj.qb_modified_at || ""
  ];

  while (row.length < COLUMNS.length) row.push("");
  return row.slice(0, COLUMNS.length);
}

/*
========================================
CREATE PAYLOAD
========================================
*/
function createPayload(e) {
  return {
    DisplayName: e.DisplayName,
    ...(e.CompanyName && { CompanyName: e.CompanyName }),
    ...(e.Email && { PrimaryEmailAddr: { Address: e.Email } }),
    ...(e.Phone && { PrimaryPhone: { FreeFormNumber: e.Phone } })
  };
}

/*
========================================
UPDATE PAYLOAD
========================================
*/
function updatePayload(e, syncToken) {
  return {
    Id: e.ID,
    SyncToken: syncToken,
    sparse: true,
    DisplayName: e.DisplayName,
    ...(e.CompanyName && { CompanyName: e.CompanyName }),
    ...(e.Email && { PrimaryEmailAddr: { Address: e.Email } }),
    ...(e.Phone && { PrimaryPhone: { FreeFormNumber: e.Phone } })
  };
}

/*
========================================
SYNC VENDORS
========================================
*/
async function syncVendors({ realmId }) {
  console.log("🏢 Syncing Vendors...");

  await ensureTable(realmId, TABLE, COLUMNS);

  /*
  ========================================
  STEP 1: LOAD DATA
  ========================================
  */
  const qboRes = await queryQuickBooks(
    realmId,
    "SELECT * FROM Vendor MAXRESULTS 1000"
  );

  const qbo = (qboRes.Vendor || []).map(mapQbo);

  const excelRows = await getTableRowsNormalized(realmId, TABLE);
  const excel = excelRows.map(mapExcel);

  const excelMap = new Map(
    excel.filter(x => x.ID).map(x => [String(x.ID), x])
  );

  /*
  ========================================
  STEP 2: QBO → EXCEL (MISSING RECORDS)
  ========================================
  */
  const toInsert = [];

  for (const q of qbo) {
    if (!excelMap.has(String(q.ID))) {
      toInsert.push(toRow(q));
    }
  }

  if (toInsert.length) {
    await addRows(realmId, TABLE, toInsert);
    console.log(`➕ Added ${toInsert.length} vendors to Excel`);
  }

  /*
  ========================================
  STEP 3: EXCEL → QBO (NEW RECORDS)
  ========================================
  */
  const excelAfterInsert = (await getTableRowsNormalized(realmId, TABLE)).map(mapExcel);

  for (const e of excelAfterInsert) {
    if (!e.ID && e.DisplayName) {
      const created = await createEntity(
        realmId,
        "Vendor",
        createPayload(e)
      );

      const mapped = mapQbo(created);

      await updateRowByIndex(
        realmId,
        TABLE,
        e.rowIndex,
        toRow(mapped)
      );

      console.log("🆕 Created Vendor in QBO:", mapped.DisplayName);
    }
  }

  /*
  ========================================
  STEP 4: REFRESH DATA
  ========================================
  */
  const freshQboRes = await queryQuickBooks(
    realmId,
    "SELECT * FROM Vendor MAXRESULTS 1000"
  );

  const freshQbo = (freshQboRes.Vendor || []).map(mapQbo);

  const freshExcel = (await getTableRowsNormalized(
    realmId,
    TABLE
  )).map(mapExcel);

  const freshQboMap = new Map(
    freshQbo.map(x => [String(x.ID), x])
  );

  const freshExcelMap = new Map(
    freshExcel.filter(x => x.ID).map(x => [String(x.ID), x])
  );

  /*
  ========================================
  STEP 5: CONFLICT RESOLUTION
  RULES:
  1) if QB modified datetime > excel qb_modified_at, QB wins
  2) if Excel changed and QB modified datetime ~= excel qb_modified_at, Excel wins
  3) if excel qb_modified_at is blank, push data to QB
  ========================================
  */
  for (const [id, q] of freshQboMap.entries()) {
    const e = freshExcelMap.get(id);
    if (!e) continue;

    const qHash = buildHash(q);
    const eHash = buildHash(e);

    if (qHash === eHash) {
      continue;
    }

    const qTime = toMillis(q.QbModifiedAt) ?? 0;
    const eTime = toMillis(e.qb_modified_at);

    /*
    ========================================
    CASE 1: Excel qb_modified_at blank → push to QB
    ========================================
    */
    if (!eTime) {
      console.log("🆕 Excel qb_modified_at blank → push Vendor to QBO:", id);

      const updated = await updateEntity(
        realmId,
        "Vendor",
        updatePayload(e, q.SyncToken)
      );

      const mapped = mapQbo(updated);

      await updateRowByIndex(
        realmId,
        TABLE,
        e.rowIndex,
        toRow(mapped)
      );

      continue;
    }

    /*
    ========================================
    CASE 2: QB newer → QB wins
    ========================================
    */
    if (qTime > eTime) {
      console.log("⬇️ QBO won (Vendor):", id);

      await updateRowByIndex(
        realmId,
        TABLE,
        e.rowIndex,
        toRow(q)
      );

      continue;
    }

    /*
    ========================================
    CASE 3: Excel changed and timestamps match closely → Excel wins
    ========================================
    */
    const timeDiff = Math.abs(qTime - eTime);

    if (timeDiff < 1000 && qHash !== eHash) {
      console.log("⬆️ Excel won (Vendor):", id);

      const updated = await updateEntity(
        realmId,
        "Vendor",
        updatePayload(e, q.SyncToken)
      );

      const mapped = mapQbo(updated);

      await updateRowByIndex(
        realmId,
        TABLE,
        e.rowIndex,
        toRow(mapped)
      );

      continue;
    }

    /*
    ========================================
    FALLBACK → QB wins
    ========================================
    */
    console.log("⚠️ Timestamp mismatch fallback → QB won (Vendor):", id);

    await updateRowByIndex(
      realmId,
      TABLE,
      e.rowIndex,
      toRow(q)
    );
  }

  console.log("✅ Vendors sync done");
}

module.exports = {
  syncVendors
};