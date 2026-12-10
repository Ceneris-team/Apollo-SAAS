import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { Building2, CircleCheck, CircleX, Plus, SearchX, Users } from 'lucide-react'
import { Button } from '../Button'
import { ActionMenu } from '../ActionMenu'
import {
  Avatar,
  DataPanel,
  DataTable,
  EmptyState,
  PageHeader,
  Pagination,
  StatCard,
  StatusBadge,
} from '../DataDisplay'
import { claseCelda, claseFila, iniciales } from '../estilos'

const meta = {
  title: 'Componentes/Datos',
  component: DataPanel,
  parameters: {
    docs: {
      description: {
        component:
          'Piezas de los listados administrativos: encabezado de página, indicadores, panel con tabla, ' +
          'estados, avatar y paginación. Import: `shared/components/ui/DataDisplay` (clases de fila y celda ' +
          'en `ui/estilos`). Datos de ejemplo.',
      },
    },
  },
} satisfies Meta<typeof DataPanel>

export default meta
type Story = StoryObj

const FILAS = [
  {
    nombre: 'Carlos Mendoza Valle',
    usuario: 'carlos.mendoza',
    area: 'Operaciones Mina',
    activo: true,
  },
  {
    nombre: 'Andrea Rivas Santillán',
    usuario: 'andrea.rivas',
    area: 'Planta Concentradora',
    activo: true,
  },
  {
    nombre: 'Marcos Delgado Ruiz',
    usuario: 'marcos.delgado',
    area: 'Mantenimiento',
    activo: false,
  },
]

export const Encabezado: Story = {
  name: 'PageHeader',
  render: () => (
    <PageHeader
      titulo="Usuarios"
      descripcion="Personas de la empresa con acceso a Apollo."
      accion={
        <Button>
          <Plus aria-hidden />
          Nuevo usuario
        </Button>
      }
    />
  ),
}

export const Indicadores: Story = {
  name: 'StatCard',
  render: () => (
    <div className="grid max-w-[720px] grid-cols-3 gap-4">
      <StatCard etiqueta="Usuarios activos" valor={248} icono={<Users />} nota="+12 este mes" />
      <StatCard etiqueta="Empresas" valor={14} icono={<Building2 />} />
      <StatCard etiqueta="Cargando" valor={null} icono={<Users />} />
    </div>
  ),
}

export const IndicadoresDeEstado: Story = {
  name: 'StatCard con tono de estado',
  parameters: {
    docs: {
      description: {
        story:
          '`tono="exito"` o `tono="inactivo"`: el icono usa el par fijo del estado y no el tinte ' +
          'de la marca, así se distingue con cualquier tema de empresa (prueba «Empresa demo · ' +
          'verde»). Por defecto `tono="marca"`.',
      },
    },
  },
  render: () => (
    <div className="grid max-w-[720px] grid-cols-3 gap-4">
      <StatCard destacada etiqueta="Total usuarios" valor={262} icono={<Users />} />
      <StatCard etiqueta="Activos" valor={248} icono={<CircleCheck />} tono="exito" />
      <StatCard etiqueta="Inactivos" valor={14} icono={<CircleX />} tono="inactivo" />
    </div>
  ),
}

export const Estados: Story = {
  name: 'StatusBadge y Avatar',
  render: () => (
    <div className="flex items-center gap-4">
      <StatusBadge activo>Activo</StatusBadge>
      <StatusBadge activo={false}>Suspendida</StatusBadge>
      <Avatar texto="CM" semilla="carlos" />
      <Avatar texto="AR" semilla="andrea" />
      <Avatar texto="MD" semilla="marcos-d" />
    </div>
  ),
}

export const Listado: Story = {
  name: 'DataPanel + DataTable',
  render: function Render() {
    const [pagina, setPagina] = useState(1)
    return (
      <DataPanel
        titulo="Usuarios"
        contador="3 de 248 usuarios"
        pie={
          <>
            <span className="text-[12px] text-muted-foreground">Página {pagina} de 50</span>
            <Pagination pagina={pagina} paginas={50} onPagina={setPagina} />
          </>
        }
      >
        <DataTable
          etiqueta="Usuarios"
          columnas={[
            { titulo: 'Usuario' },
            { titulo: 'Área' },
            { titulo: 'Estado' },
            { titulo: 'Acciones', oculto: true, className: 'text-right' },
          ]}
        >
          {FILAS.map((f) => (
            <tr key={f.usuario} className={claseFila}>
              <td className={claseCelda}>
                <div className="flex items-center gap-3">
                  <Avatar texto={iniciales(...f.nombre.split(' '))} semilla={f.usuario} />
                  <div className="flex flex-col">
                    <span className="font-medium">{f.nombre}</span>
                    <span className="text-[12px] text-muted-foreground">@{f.usuario}</span>
                  </div>
                </div>
              </td>
              <td className={claseCelda}>{f.area}</td>
              <td className={claseCelda}>
                <StatusBadge activo={f.activo}>{f.activo ? 'Activo' : 'Inactivo'}</StatusBadge>
              </td>
              <td className={`${claseCelda} text-right`}>
                <ActionMenu
                  etiqueta={`Acciones para ${f.nombre}`}
                  acciones={[
                    { etiqueta: 'Editar', onSeleccionar: () => undefined },
                    { etiqueta: 'Desactivar', destructiva: true, onSeleccionar: () => undefined },
                  ]}
                />
              </td>
            </tr>
          ))}
        </DataTable>
      </DataPanel>
    )
  },
}

export const SinResultados: Story = {
  name: 'EmptyState',
  render: () => (
    <div className="max-w-[640px] rounded-ds-card border border-border bg-card">
      <EmptyState
        icono={<SearchX />}
        titulo="Sin resultados"
        descripcion="Prueba con otro nombre o quita los filtros."
        accion={<Button variante="secondary">Limpiar filtros</Button>}
      />
    </div>
  ),
}
