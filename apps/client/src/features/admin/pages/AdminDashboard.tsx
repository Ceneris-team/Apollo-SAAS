import { useState } from 'react'
import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { KpiCards } from './KpiCards'
import { WorkerTable } from './WorkerTable'
import { WorkerDetailPanel } from './WorkerDetailPanel'

export const AdminDashboard = () => {
  const [selectedWorker, setSelectedWorker] = useState(1)
  return (
    <div className="w-full">
      <Sidebar />
      <div className="lg:pl-64">
        <Header />
        <main
          id="resumen"
          className="min-h-screen w-full scroll-mt-20 bg-surface px-4 py-6 sm:px-8 lg:px-12"
        >
          <div className="flex flex-col w-full">
            <KpiCards />
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div
                id="trabajadores"
                className="flex min-w-0 scroll-mt-20 flex-col gap-4 xl:col-span-7"
              >
                <WorkerTable onWorkerSelect={setSelectedWorker} selectedWorkerId={selectedWorker} />
                <div className="bg-surface-container-low p-6 rounded flex items-center justify-between mb-6">
                  <span className="material-symbols-outlined text-apollo-azul text-[24px]">
                    verified_user
                  </span>
                  <div className="flex flex-col">
                    <span className="font-headline-sm text-body-sm text-on-surface font-semibold">
                      Auditoría DS 024-2016-EM Minería
                    </span>
                    <span className="font-body-sm text-body-sm text-outline">
                      Todos los registros y firmas digitales cumplen con la normativa nacional de
                      seguridad laboral.
                    </span>
                  </div>
                  <span className="font-code-sm text-code-sm text-tertiary bg-surface-container-highest px-4 py-1 rounded">
                    SIN OBSERVACIONES
                  </span>
                </div>
              </div>
              <div className="xl:col-span-5 flex flex-col gap-6">
                <WorkerDetailPanel workerId={selectedWorker} />
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
