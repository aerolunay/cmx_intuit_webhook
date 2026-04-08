// services/sync/syncProgressStore.js

const progressStore = {};

const STATUS = {
  STARTING: "starting",
  PENDING: "pending",
  RUNNING: "running",
  COMPLETE: "complete",
  COMPLETED: "completed",
  FAILED: "failed",
};

function calculatePercent(entry) {
  if (!entry || !Array.isArray(entry.datasets) || entry.datasets.length === 0) {
    return 0;
  }

  const total = entry.datasets.length;
  const completed = entry.datasets.filter(
    (d) => d.status === STATUS.COMPLETE
  ).length;

  return Math.round((completed / total) * 100);
}

function initProgress(realmId, datasets) {
  progressStore[realmId] = {
    realmId,
    status: STATUS.STARTING,
    error: null,
    startedAt: new Date().toISOString(),
    completedAt: null,
    currentDataset: null,
    percent: 0,
    datasets: (datasets || []).map((d) => ({
      name: d,
      status: STATUS.PENDING,
      startedAt: null,
      completedAt: null,
      error: null,
    })),
  };
}

function setStatus(realmId, status, error = null) {
  const entry = progressStore[realmId];
  if (!entry) return;

  entry.status = status;
  entry.error = error;

  if (status === STATUS.COMPLETED || status === STATUS.FAILED) {
    entry.completedAt = new Date().toISOString();
    entry.currentDataset = null;
  }

  entry.percent = calculatePercent(entry);
}

function updateDataset(realmId, dataset, status) {
  const entry = progressStore[realmId];
  if (!entry) return;

  const ds = entry.datasets.find((d) => d.name === dataset);
  if (!ds) return;

  ds.status = status;

  if (status === STATUS.RUNNING) {
    ds.startedAt = ds.startedAt || new Date().toISOString();
    entry.currentDataset = dataset;
  }

  if (status === STATUS.COMPLETE || status === STATUS.FAILED) {
    ds.completedAt = new Date().toISOString();
  }

  entry.percent = calculatePercent(entry);
}

function completeProgress(realmId) {
  const entry = progressStore[realmId];
  if (!entry) return;

  entry.status = STATUS.COMPLETED;
  entry.completedAt = new Date().toISOString();
  entry.currentDataset = null;
  entry.percent = 100;
}

function failDataset(realmId, dataset, error = null) {
  const entry = progressStore[realmId];
  if (!entry) return;

  const ds = entry.datasets.find((d) => d.name === dataset);
  if (ds) {
    ds.status = STATUS.FAILED;
    ds.error = error;
    ds.completedAt = new Date().toISOString();
  }

  entry.status = STATUS.FAILED;
  entry.error = error;
  entry.completedAt = new Date().toISOString();
  entry.currentDataset = null;
  entry.percent = calculatePercent(entry);
}

function getProgress(realmId) {
  return progressStore[realmId] || null;
}

function clearProgress(realmId) {
  delete progressStore[realmId];
}

function scheduleCleanup(realmId, delayMs = 5 * 60 * 1000) {
  setTimeout(() => {
    clearProgress(realmId);
  }, delayMs);
}

module.exports = {
  STATUS,
  initProgress,
  setStatus,
  updateDataset,
  completeProgress,
  failDataset,
  getProgress,
  clearProgress,
  scheduleCleanup,
};