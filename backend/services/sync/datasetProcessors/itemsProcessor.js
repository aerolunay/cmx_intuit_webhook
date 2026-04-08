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

const TABLE = "Items";

const COLUMNS = [
  "ID",
  "Name",
  "IncomeAccount",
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
    obj.Name || "",
    obj.Type || "",
    obj.IncomeAccount || "",
    obj.UnitPrice || ""
  ]);
}

/*
========================================
MAP QBO → FLAT
========================================
*/
function mapQbo(i) {
  return {
    ID: String(i.Id || ""),
    Name: i.Name || "",
    IncomeAccount: i.IncomeAccountRef?.value || "",
    SyncToken: i.SyncToken || "",
    QbModifiedAt: i.MetaData?.LastUpdatedTime || ""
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
    Name: v[1] || "",
    IncomeAccount: v[2] || "",
    Hash: v[3] || "",
    qb_modified_at: v[4] || ""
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
    obj.Name || "",
    obj.IncomeAccount || "",
    buildHash(obj),
    obj.QbModifiedAt || obj.qb_modified_at || ""
  ];
}

/*
========================================
GET DEFAULT INCOME ACCOUNT
========================================
*/
async function getDefaultIncomeAccount(realmId) {
  const res = await queryQuickBooks(
    realmId,
    "SELECT * FROM Account WHERE AccountType = 'Income' MAXRESULTS 1"
  );

  return res.Account?.[0]?.Id || null;
}

/*
========================================
CREATE PAYLOAD
========================================
*/
function createPayload(e, accountId) {
  return {
    Name: e.Name,
    Type: "Service",
    IncomeAccountRef: {
      value: accountId
    }
  };
}

/*
========================================
UPDATE PAYLOAD
========================================
*/
function updatePayload(e, syncToken, accountId) {
  return {
    Id: e.ID,
    SyncToken: syncToken,
    sparse: true,
    Name: e.Name,
    IncomeAccountRef: {
      value: accountId
    }
  };
}

/*
========================================
SYNC ITEMS
========================================
*/
async function syncItems({ realmId }) {
  console.log("📦 Syncing Items...");

  await ensureTable(realmId, TABLE, COLUMNS);

  const defaultAccountId = await getDefaultIncomeAccount(realmId);

  if (!defaultAccountId) {
    throw new Error("No Income Account found in QBO");
  }

  /*
  ========================================
  LOAD DATA
  ========================================
  */
  const qboRes = await queryQuickBooks(
    realmId,
    "SELECT * FROM Item MAXRESULTS 1000"
  );

  const qbo = (qboRes.Item || []).map(mapQbo);

  const excelRows = await getTableRowsNormalized(realmId, TABLE);
  const excel = excelRows.map(mapExcel);

  const qboMap = new Map(qbo.map(x => [String(x.ID), x]));
  const excelMap = new Map(excel.filter(x => x.ID).map(x => [String(x.ID), x]));

  /*
  ========================================
  QBO → EXCEL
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
    console.log(`➕ Added ${toInsert.length} items`);
  }

  /*
  ========================================
  EXCEL → QBO (new)
  ========================================
  */
  const excelAfterInsert = (await getTableRowsNormalized(realmId, TABLE)).map(mapExcel);

  for (const e of excelAfterInsert) {
    if (!e.ID && e.Name) {
      const created = await createEntity(
        realmId,
        "Item",
        createPayload(e, defaultAccountId)
      );

      const mapped = mapQbo(created);

      await updateRowByIndex(
        realmId,
        TABLE,
        e.rowIndex,
        toRow(mapped)
      );

      console.log("🆕 Created Item:", mapped.Name);
    }
  }

  /*
  ========================================
  REFRESH
  ========================================
  */
  const freshQbo = (await queryQuickBooks(
    realmId,
    "SELECT * FROM Item MAXRESULTS 1000"
  )).Item.map(mapQbo);

  const freshExcel = (await getTableRowsNormalized(
    realmId,
    TABLE
  )).map(mapExcel);

  const freshQboMap = new Map(freshQbo.map(x => [String(x.ID), x]));
  const freshExcelMap = new Map(freshExcel.filter(x => x.ID).map(x => [String(x.ID), x]));

  /*
  ========================================
  CONFLICT RESOLUTION
  ========================================
  */
  for (const [id, q] of freshQboMap.entries()) {
    const e = freshExcelMap.get(id);
    if (!e) continue;

    const qHash = buildHash(q);
    const eHash = buildHash(e);

    if (qHash === eHash) continue;

    const qTime = new Date(q.QbModifiedAt).getTime();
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

      console.log("⬇️ QBO won (Item):", id);

    } else {
      const updated = await updateEntity(
        realmId,
        "Item",
        updatePayload(e, q.SyncToken, defaultAccountId)
      );

      const mapped = mapQbo(updated);

      await updateRowByIndex(
        realmId,
        TABLE,
        e.rowIndex,
        toRow(mapped)
      );

      console.log("⬆️ Excel won (Item):", id);
    }
  }

  console.log("✅ Items sync done");
}

module.exports = {
  syncItems
};