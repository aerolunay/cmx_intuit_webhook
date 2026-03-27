// services/sync/syncProgressStore.js

const progressStore = {};

function initProgress(realmId, datasets) {
  progressStore[realmId] = {
    status: "running",
    datasets: datasets.map(d => ({
      name: d,
      status: "pending"
    }))
  };
}

function updateDataset(realmId, dataset, status) {
  const entry = progressStore[realmId];
  if (!entry) return;

  const ds = entry.datasets.find(d => d.name === dataset);
  if (ds) ds.status = status;
}

function completeProgress(realmId) {
  if (progressStore[realmId]) {
    progressStore[realmId].status = "completed";
  }
}

function failDataset(realmId, dataset) {
  updateDataset(realmId, dataset, "failed");
}

function getProgress(realmId) {
  return progressStore[realmId] || null;
}

module.exports = {
  initProgress,
  updateDataset,
  completeProgress,
  failDataset,
  getProgress
};