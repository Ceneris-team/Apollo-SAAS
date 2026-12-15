// QA HU-60 · Jest contra la API local (:3160) y la base aislada apollo_hu60.
module.exports = { rootDir: __dirname, testMatch: ['**/qa_hu60_api.spec.cjs'], testEnvironment: 'node', testTimeout: 60000 }
