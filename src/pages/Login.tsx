import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { Mail, Lock, ArrowRight, ShieldCheck, Eye, EyeOff } from 'lucide-react'
import { loginToSheets } from '../services/googleSheetsService'

export default function Login() {
    const { dispatch, addToast } = useApp()
    const navigate = useNavigate()
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [isLoading, setIsLoading] = useState(false)
    const [showPassword, setShowPassword] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault()
        setError(null)

        if (!email || !password) {
            setError('กรุณากรอกอีเมลและรหัสผ่านให้ครบถ้วน')
            addToast('กรุณากรอกอีเมลและรหัสผ่าน', 'error')
            return
        }

        setIsLoading(true)

        try {
            const res = await loginToSheets(email, password)
            if (res.success) {
                const displayName = res.user?.name || email.split('@')[0]
                dispatch({
                    type: 'LOGIN',
                    payload: {
                        email: res.user?.email || email.trim(),
                        name: displayName,
                        role: res.user?.role || '',
                        status: res.user?.status || 'active',
                    }
                })
                addToast(`ยินดีต้อนรับ ${displayName} เข้าสู่ระบบ`, 'success')
                navigate('/', { replace: true })
            } else {
                setError(res.error || 'อีเมลหรือรหัสผ่านไม่ถูกต้อง')
                addToast(res.error || 'อีเมลหรือรหัสผ่านไม่ถูกต้อง', 'error')
            }
        } catch (err) {
            setError('เกิดข้อผิดพลาดในการเชื่อมต่อระบบตรวจสอบ')
            addToast('เกิดข้อผิดพลาดในการเชื่อมต่อระบบ', 'error')
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <div className="min-h-screen bg-transparent flex items-center justify-center p-4 font-sans">


            <div className="w-full max-w-md relative z-10">
                <div className="glass-panel rounded-[2rem] p-8 sm:p-10 shadow-2xl border-white/60">

                    <div className="text-center mb-10">
                        <div className="w-24 h-24 rounded-[2rem] mx-auto flex items-center justify-center shadow-sm transform hover:scale-105 transition-transform duration-300 mb-6 overflow-hidden bg-white dark:bg-slate-800">
                            <img src="/logo.png" alt="Logo" className="w-full h-full object-cover" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; (e.currentTarget.nextElementSibling as HTMLElement).style.display = 'flex'; }} />
                            <div className="hidden w-full h-full bg-indigo-600 items-center justify-center">
                                <span className="text-white font-bold text-4xl">พ</span>
                            </div>
                        </div>
                        <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-slate-800 to-slate-600 dark:from-slate-100 dark:to-slate-300 mb-2">
                            PHAYUNG RAK
                        </h1>
                        <p className="text-slate-500 dark:text-slate-400 font-medium">ระบบติดตามสุขภาพและไม้เท้าอัจฉริยะ</p>
                    </div>

                    {error && (
                        <div className="mb-6 text-center animate-in fade-in">
                            <p className="text-sm font-medium text-red-500 dark:text-red-400">{error}</p>
                        </div>
                    )}

                    <form onSubmit={handleLogin} className="space-y-6">
                        <div className="space-y-4">
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                    <Mail className="h-5 w-5 text-slate-400" />
                                </div>
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="w-full pl-11 pr-4 py-3.5 bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 rounded-xl text-slate-700 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 transition-all outline-none"
                                    placeholder="อีเมลผู้ดูแลระบบ"
                                    autoComplete="email"
                                />
                            </div>

                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                    <Lock className="h-5 w-5 text-slate-400" />
                                </div>
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="w-full pl-11 pr-12 py-3.5 bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 rounded-xl text-slate-700 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 transition-all outline-none"
                                    placeholder="รหัสผ่าน"
                                    autoComplete="current-password"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(v => !v)}
                                    className="absolute inset-y-0 right-0 pr-4 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                                    aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                                >
                                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center justify-between text-sm">
                            <label className="flex items-center text-slate-600 dark:text-slate-400 cursor-pointer">
                                <input type="checkbox" className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 w-4 h-4 mr-2 cursor-pointer" />
                                <span>จำฉันไว้ในระบบ</span>
                            </label>
                            <a href="#" className="font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 dark:hover:text-indigo-300 transition-colors">
                                ลืมรหัสผ่าน?
                            </a>
                        </div>

                        <button
                            type="submit"
                            disabled={isLoading}
                            className={`w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl py-4 font-semibold text-lg transition-all ${isLoading ? 'opacity-70 cursor-not-allowed' : ''}`}
                        >
                            {isLoading ? (
                                <div className="w-6 h-6 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                            ) : (
                                <>
                                    <span>เข้าสู่ระบบ</span>
                                    <ArrowRight className="w-5 h-5" />
                                </>
                            )}
                        </button>
                    </form>

                    <div className="mt-8 pt-6 border-t border-slate-200/50 dark:border-slate-700/50 text-center">
                        <div className="flex items-center justify-center gap-2 text-slate-500 dark:text-slate-400 text-sm">
                            <ShieldCheck className="w-4 h-4" />
                            <span>ระบบรักษาความปลอดภัยระดับทางการแพทย์</span>
                        </div>
                    </div>
                </div>

                {/* Small copyright at bottom */}
                <p className="text-center text-slate-400 text-sm mt-8">
                    &copy; {new Date().getFullYear()} Phayung Rak - Smart Walking Stick
                </p>
            </div>
        </div>
    )
}
