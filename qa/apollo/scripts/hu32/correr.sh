cd C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/_local/hu32; E=C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/03_Evidencias/HU32/R1-1dd323e
node ../../../../apps/api/node_modules/jest/bin/jest.js --rootDir . --config '{"testMatch":["**/*.test.cjs"],"testEnvironment":"node"}' --maxWorkers 3 --testTimeout 60000 --verbose --json --outputFile=$E/jest.json > $E/jest.log 2>&1; echo exit $?
