module.exports={rootDir:__dirname,testEnvironment:'node',testMatch:['**/'+(process.env.QA_SUITE||'*')+'.test.cjs'],testTimeout:30000,transform:{},maxWorkers:1}
