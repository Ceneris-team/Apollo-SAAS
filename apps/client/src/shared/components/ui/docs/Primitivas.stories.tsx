import type { Meta, StoryObj } from '@storybook/react-vite'
import { Avatar, AvatarFallback } from '../base/avatar'
import { Badge } from '../base/badge'
import { Button } from '../base/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../base/card'
import { Input } from '../base/input'
import { Label } from '../base/label'
import { Progress } from '../base/progress'
import { Separator } from '../base/separator'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../base/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '../base/tooltip'

const meta = {
  title: 'Primitivas shadcn/Catálogo',
  component: Card,
  parameters: {
    docs: {
      description: {
        component:
          'Primitivas de shadcn/ui (`shared/components/ui/base/`), generadas con `pnpm ui:add`. Usan la misma ' +
          'capa de tokens, así que también siguen el tema de la empresa. Son la base para construir ' +
          'componentes Apollo nuevos (p. ej. las tarjetas KPI y la tabla de la vista del supervisor); en las ' +
          'pantallas se prefieren los componentes Apollo cuando existen.',
      },
    },
  },
} satisfies Meta<typeof Card>

export default meta
type Story = StoryObj

export const Tarjeta: Story = {
  name: 'Card',
  render: () => (
    <Card className="w-[320px]">
      <CardHeader>
        <CardDescription>Cumplimiento de cursos</CardDescription>
        <CardTitle className="text-[28px]">86.4 %</CardTitle>
      </CardHeader>
      <CardContent>
        <Progress value={86.4} />
      </CardContent>
    </Card>
  ),
}

export const Insignias: Story = {
  name: 'Badge',
  render: () => (
    <div className="flex gap-2">
      <Badge>Primario</Badge>
      <Badge variant="secondary">Secundario</Badge>
      <Badge variant="outline">Outline</Badge>
      <Badge variant="destructive">Pendiente</Badge>
    </div>
  ),
}

export const Progreso: Story = {
  name: 'Progress',
  render: () => (
    <div className="flex w-[320px] flex-col gap-3">
      <Progress value={100} />
      <Progress value={60} />
      <Progress value={20} />
    </div>
  ),
}

export const Tabla: Story = {
  name: 'Table',
  render: () => (
    <Table className="max-w-[560px]">
      <TableHeader>
        <TableRow>
          <TableHead>Trabajador</TableHead>
          <TableHead>Capacitaciones</TableHead>
          <TableHead>Última nota</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>Carlos Mendoza</TableCell>
          <TableCell>5 / 5</TableCell>
          <TableCell>18.5</TableCell>
        </TableRow>
        <TableRow>
          <TableCell>Andrea Rivas</TableCell>
          <TableCell>4 / 5</TableCell>
          <TableCell>16.0</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  ),
}

export const Varios: Story = {
  name: 'Avatar, Tooltip, Input, Separator, Button',
  render: () => (
    <div className="flex w-[360px] flex-col gap-4">
      <div className="flex items-center gap-3">
        <Avatar>
          <AvatarFallback>CM</AvatarFallback>
        </Avatar>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="outline" size="sm">
              Pasa el cursor
            </Button>
          </TooltipTrigger>
          <TooltipContent>Tooltip de Radix</TooltipContent>
        </Tooltip>
        <Button size="sm">Botón shadcn</Button>
      </div>
      <Separator />
      <div className="flex flex-col gap-2">
        <Label htmlFor="p-dni">DNI</Label>
        <Input id="p-dni" placeholder="74829103" />
      </div>
    </div>
  ),
}
