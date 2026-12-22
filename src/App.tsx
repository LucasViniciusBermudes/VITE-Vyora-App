import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Eye,
  EyeOff,
  LockKeyhole,
  LogOut,
  Mail,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'

type View = 'login' | 'signup' | 'recovery' | 'update-password'
type AccountRole = 'student' | 'personal' | 'admin'

const roleLabels: Record<AccountRole, string> = {
  student: 'Aluno',
  personal: 'Personal trainer',
  admin: 'Administrador',
}

function App() {
  const [view, setView] = useState<View>('login')
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [profileReady, setProfileReady] = useState(false)
  const [role, setRole] = useState<AccountRole>('student')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true)
      return
    }

    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (sessionError) setError('Não foi possível recuperar sua sessão. Entre novamente.')
      setSession(data.session)
      setAuthReady(true)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession)
      if (event === 'PASSWORD_RECOVERY') {
        setView('update-password')
        setMessage('Defina uma nova senha para sua conta.')
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    let active = true

    async function loadProfile() {
      if (!supabase || !session?.user) {
        setProfileReady(true)
        return
      }

      setProfileReady(false)
      const [{ data: profile, error: profileError }, { data: roleRecord, error: roleError }] = await Promise.all([
        supabase.from('profiles').select('account_type').eq('id', session.user.id).maybeSingle(),
        supabase.from('user_roles').select('role').eq('user_id', session.user.id).maybeSingle(),
      ])

      if (!active) return

      if (profileError || roleError) {
        setError('Sua sessão foi iniciada, mas não foi possível carregar suas permissões. Atualize a página ou entre novamente.')
        setRole('student')
      } else {
        const resolvedRole = roleRecord?.role === 'admin'
          ? 'admin'
          : profile?.account_type === 'personal' ? 'personal' : 'student'
        setRole(resolvedRole)
      }
      setProfileReady(true)
    }

    loadProfile()
    return () => { active = false }
  }, [session?.user.id])

  const resetFeedback = () => {
    setMessage('')
    setError('')
  }

  const changeView = (nextView: View) => {
    setView(nextView)
    setPassword('')
    setConfirmPassword('')
    resetFeedback()
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    resetFeedback()

    if (!isSupabaseConfigured || !supabase) {
      setError('A autenticação ainda não foi conectada ao Supabase. Configure as variáveis de ambiente para continuar.')
      return
    }

    if ((view === 'signup' || view === 'update-password') && password.length < 8) {
      setError('Sua senha precisa ter pelo menos 8 caracteres.')
      return
    }

    if (view === 'signup' && password !== confirmPassword) {
      setError('As senhas não coincidem. Confira os dois campos.')
      return
    }

    if (view === 'update-password' && password !== confirmPassword) {
      setError('As senhas não coincidem. Confira os dois campos.')
      return
    }

    setLoading(true)
    try {
      if (view === 'signup') {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: window.location.origin },
        })
        if (authError) throw authError
        if (data.session) setMessage('Conta criada! Você já está conectado à VYORA.')
        else setMessage('Cadastro iniciado! Confira seu e-mail para confirmar sua conta.')
      } else if (view === 'login') {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (authError) throw authError
      } else if (view === 'recovery') {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin,
        })
        if (authError) throw authError
        setMessage('Se esse e-mail estiver cadastrado, enviaremos um link para redefinir sua senha.')
      } else {
        const { error: authError } = await supabase.auth.updateUser({ password })
        if (authError) throw authError
        setPassword('')
        setConfirmPassword('')
        setView('login')
        await supabase.auth.signOut()
        setMessage('Senha atualizada! Entre com sua nova senha.')
      }
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : 'Não foi possível concluir. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }

  async function handleSignOut() {
    if (!supabase) return
    setLoading(true)
    const { error: signOutError } = await supabase.auth.signOut()
    if (signOutError) setError('Não foi possível encerrar a sessão. Tente novamente.')
    else {
      setRole('student')
      setView('login')
      setPassword('')
      resetFeedback()
    }
    setLoading(false)
  }

  if (!authReady || (session && !profileReady)) {
    return <main className="auth-shell"><div className="loading-screen">Preparando sua experiência VYORA...</div></main>
  }

  if (session && profileReady && view !== 'update-password') {
    return (
      <main className="auth-shell app-shell">
        <header className="topbar">
          <a className="brand" href="/" aria-label="VYORA início">
            <img className="brand-mark" src="/vyora-logo-original-traced.svg" alt="" />
            <span>VYORA</span>
          </a>
          <button className="logout-button" type="button" onClick={handleSignOut} disabled={loading}>
            <LogOut size={15} /> Sair
          </button>
        </header>
        <section className="welcome-panel">
          <div className="welcome-icon"><ShieldCheck size={24} /></div>
          <span className="form-kicker">ACESSO AUTENTICADO</span>
          <h1>Bem-vindo à<br /><span>VYORA.</span></h1>
          <p className="intro-copy">Sua sessão está ativa e sua conta está protegida.</p>
          <div className="account-summary">
            <div className="account-avatar"><UserRound size={20} /></div>
            <div><strong>{session.user.email}</strong><small>{roleLabels[role]}</small></div>
          </div>
          <p className="coming-soon">Estamos preparando seu espaço de evolução. As funcionalidades da sua área estarão disponíveis nas próximas etapas.</p>
          {error && <div className="feedback error-feedback" role="alert">{error}</div>}
        </section>
        <footer className="page-footer"><span>© 2026 VYORA. Todos os direitos reservados.</span><span>FEITO PARA EVOLUIR <span className="footer-dot">●</span></span></footer>
      </main>
    )
  }

  const isRecovery = view === 'recovery'
  const isSignup = view === 'signup'
  const isUpdatingPassword = view === 'update-password'

  return (
    <main className="auth-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="VYORA início">
          <img className="brand-mark" src="/vyora-logo-original-traced.svg" alt="" />
          <span>VYORA</span>
        </a>
        <a className="top-link" href="https://github.com/LucasViniciusBermudes/VITE-Vyora-Website" target="_blank" rel="noreferrer">
          Conheça a VYORA <ArrowUpRight size={15} />
        </a>
      </header>

      <section className="auth-layout">
        <div className="intro-panel">
          <div className="eyebrow"><span className="eyebrow-line" /> PERFORMANCE COM PROPÓSITO</div>
          <h1>Sua evolução<br />começa <span>aqui.</span></h1>
          <p className="intro-copy">Treino, consistência e inteligência trabalhando juntos. Entre na sua jornada com a VYORA.</p>
        </div>

        <div className="form-panel">
          <div className="form-card">
            <div className="form-heading">
              <span className="form-kicker">{isUpdatingPassword ? 'SEGURANÇA DA CONTA' : isRecovery ? 'RECUPERE SEU ACESSO' : isSignup ? 'COMECE SUA JORNADA' : 'BEM-VINDO DE VOLTA'}</span>
              <h2>{isUpdatingPassword ? 'Nova senha' : isRecovery ? 'Redefinir senha' : isSignup ? 'Crie sua conta' : 'Acesse sua conta'}</h2>
              <p>{isUpdatingPassword ? 'Escolha uma nova senha para continuar.' : isRecovery ? 'Vamos enviar um link para seu e-mail.' : isSignup ? 'Só precisamos do básico para começar.' : 'Entre para continuar sua evolução.'}</p>
            </div>

            <form onSubmit={handleSubmit}>
              {!isUpdatingPassword && <>
                <label htmlFor="email">E-mail</label>
                <div className="input-wrap">
                  <Mail size={17} />
                  <input id="email" type="email" placeholder="seuemail@exemplo.com" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
                </div>
              </>}

              {!isRecovery && <>
                <label htmlFor="password">Senha</label>
                <div className="input-wrap">
                  <LockKeyhole size={17} />
                  <input id="password" type={showPassword ? 'text' : 'password'} placeholder="Mínimo de 8 caracteres" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={isSignup || isUpdatingPassword ? 'new-password' : 'current-password'} minLength={8} required />
                  <button className="visibility-button" type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}>
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </>}

              {(isSignup || isUpdatingPassword) && <>
                <label htmlFor="confirm-password">Confirmar senha</label>
                <div className={`input-wrap ${confirmPassword && confirmPassword !== password ? 'input-error' : ''}`}>
                  <LockKeyhole size={17} />
                  <input id="confirm-password" type={showPassword ? 'text' : 'password'} placeholder="Digite sua senha novamente" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" minLength={8} required />
                  {confirmPassword && confirmPassword === password && <Check className="match-icon" size={17} />}
                </div>
                {confirmPassword && confirmPassword !== password && <small className="field-hint">As senhas precisam ser iguais.</small>}
              </>}

              {view === 'login' && <button className="forgot-link" type="button" onClick={() => changeView('recovery')}>Esqueceu sua senha?</button>}
              {error && <div className="feedback error-feedback" role="alert">{error}</div>}
              {message && <div className="feedback success-feedback" role="status">{message}</div>}

              <button className="submit-button" type="submit" disabled={loading}>
                {loading ? 'Aguarde...' : isUpdatingPassword ? 'Atualizar senha' : isRecovery ? 'Enviar link de recuperação' : isSignup ? 'Criar minha conta' : 'Entrar na VYORA'}
                {!loading && <ArrowRight size={17} />}
              </button>
            </form>

            <div className="form-switch">
              {isUpdatingPassword ? <button onClick={() => changeView('login')}>Voltar ao login</button> : isRecovery ? <>Lembrou sua senha? <button onClick={() => changeView('login')}>Voltar ao login</button></> : isSignup ? <>Já tem uma conta? <button onClick={() => changeView('login')}>Fazer login</button></> : <>Ainda não tem uma conta? <button onClick={() => changeView('signup')}>Criar conta</button></>}
            </div>
            <div className="secure-note"><LockKeyhole size={12} /> Seus dados são protegidos e mantidos em segurança.</div>
          </div>
        </div>
      </section>

      <footer className="page-footer">
        <span>© 2026 VYORA. Todos os direitos reservados.</span>
        <span>FEITO PARA EVOLUIR <span className="footer-dot">●</span></span>
      </footer>
    </main>
  )
}

export default App
