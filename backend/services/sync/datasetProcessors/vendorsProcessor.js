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
  return [
    String(obj.ID || ""),
    obj.DisplayName || "",
    obj.CompanyName || "",
    obj.Email || "",
    obj.Phone || "",
    buildHash(obj),
    obj.QbModifiedAt || obj.qb_modified_at || ""
  ];
}

/*
========================================
CREATE PAYLOAD
========================================
*/
function createPayload(e) {
  const payload = {
    DisplayName: e.DisplayName
  };

  if (e.CompanyName) payload.CompanyName = e.CompanyName;
  if (e.Email) payload.PrimaryEmailAddr = { Address: e.Email };
  if (e.Phone) payload.PrimaryPhone = { FreeFormNumber: e.Phone };

  return payload;
}

/*
========================================
UPDATE PAYLOAD
========================================
*/
function updatePayload(e, syncToken) {
  const payload = {
    Id: e.ID,
    SyncToken: syncToken,
    sparse: true,
    DisplayName: e.DisplayName
  };

  if (e.CompanyName) payload.CompanyName = e.CompanyName;
  if (e.Email) payload.PrimaryEmailAddr = { Address: e.Email };
  if (e.Phone) payload.PrimaryPhone = { FreeFormNumber: e.Phone };

  return payload;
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

  const qboMap = new Map(qbo.map(x => [String(x.ID), x]));
  const excelMap = new Map(excel.filter(x => x.ID).map(x => [String(x.ID), x]));

  /*
  ========================================
  STEP 2: QBO → EXCEL (missing)
  ========================================
  */
  const toInsert = [];
  const excelHashes = new Set(excel.map(e => buildHash(e)));

  for (const q of qbo) {
    const existsById = excelMap.has(String(q.ID));
    const existsByHash = excelHashes.has(buildHash(q));

    if (!existsById && !existsByHash) {
      toInsert.push(toRow(q));
    }
  }

  if (toInsert.length) {
    await addRows(realmId, TABLE, toInsert);
    console.log(`➕ Added ${toInsert.length} vendors to Excel`);
  }

  /*
  ========================================
  STEP 3: EXCEL → QBO (new)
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
  const freshQbo = (await queryQuickBooks(
    realmId,
    "SELECT * FROM Vendor MAXRESULTS 1000"
  )).Vendor.map(mapQbo);

  const freshExcel = (await getTableRowsNormalized(
    realmId,
    TABLE
  )).map(mapExcel);

  const freshQboMap = new Map(freshQbo.map(x => [String(x.ID), x]));
  const freshExcelMap = new Map(freshExcel.filter(x => x.ID).map(x => [String(x.ID), x]));

  /*
  ========================================
  STEP 5: CONFLICT RESOLUTION
  ========================================
  */
  for (const [id, q] of freshQboMap.entries()) {
    const e = freshExcelMap.get(id);
    if (!e) continue;

    const qHash = buildHash(q);
    const eHash = buildHash(e);

    if (qHash === eHash) continue;

    const qTime = q.QbModifiedAt ? new Date(q.QbModifiedAt).getTime() : 0;
    const eTime = e.qb_modified_at
      ? new Date(e.qb_modified_at).getTime()
      : 0;

    if (qTime > eTime) {
      await updateRowByIndex(
        realmId,
        TABLE,
        e.rowIndex,
        toRow(q)
      );

      console.log("⬇️ QBO won (Vendor):", id);

    } else {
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

      console.log("⬆️ Excel won (Vendor):", id);
    }
  }

  console.log("✅ Vendors sync done");
}

module.exports = {
  syncVendors
};