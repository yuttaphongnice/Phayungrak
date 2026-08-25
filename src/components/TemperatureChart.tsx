import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { useApp } from '../context/AppContext'

const CustomTooltip = ({ active, payload, label, thresholds }: any) => {
  if (active && payload && payload.length) {
    const temp = payload[0].value
    const isCritical = temp < thresholds.min || temp > thresholds.max
    const statusText = isCritical ? 'วิกฤต' : 'ปกติ'

    return (
      <div className="p-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-xl shadow-lg border border-slate-100 dark:border-slate-800 text-xs">
        <p className="text-slate-400 font-medium mb-1">{label}</p>
        <div className="flex items-baseline gap-1.5">
          <span className={`text-2xl font-black ${isCritical ? 'text-amber-500' : 'text-slate-800 dark:text-slate-100'}`}>
            {Number(temp).toFixed(1)}
          </span>
          <span className="text-[11px] font-semibold text-slate-400">°C</span>
          <span className={`ml-2 px-2 py-0.5 rounded text-[10px] font-bold ${
            isCritical 
              ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400' 
              : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400'
          }`}>
            {statusText}
          </span>
        </div>
      </div>
    )
  }
  return null
}

export default function TemperatureChart({ data = [] }: { data?: any[] }) {
  const { state } = useApp()
  const thresholds = state.settings.temperatureThreshold
  return (
    <ResponsiveContainer width="100%" height="100%" className="min-h-[190px]">
      <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id="colorTemp" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.25} />
            <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" className="dark:opacity-10" vertical={false} />
        <XAxis
          dataKey="time"
          stroke="#94a3b8"
          fontSize={11}
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
          dy={10}
        />
        <YAxis
          stroke="#94a3b8"
          fontSize={11}
          tickLine={false}
          axisLine={false}
          domain={[35.5, 38]}
          tickFormatter={(value) => value.toFixed(1)}
          dx={-5}
        />
        <Tooltip
          content={<CustomTooltip thresholds={thresholds} />}
          cursor={{ stroke: '#f59e0b', strokeWidth: 1, strokeDasharray: '3 3' }}
        />
        <Area
          type="monotone"
          dataKey="temp"
          stroke="#f59e0b"
          strokeWidth={3}
          fill="url(#colorTemp)"
          activeDot={{ r: 6, fill: '#f59e0b', stroke: '#ffffff', strokeWidth: 2 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}
