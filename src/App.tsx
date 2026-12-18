import { useState, type FormEvent } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Eye,
  EyeOff,
  Fingerprint,
  LockKeyhole,
  Mail,
  Sparkles,
  Activity,
} from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'

type View = 'login' | 'signup' | 'recovery'

function App() {
  const [view, setView] = useState<View>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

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

    if (view === 'signup' && password !== confirmPassword) {
      setError('As senhas não coincidem. Confira os dois campos.')
      return
    }

    if (view !== 'recovery' && password.length < 8) {
      setError('Sua senha precisa ter pelo menos 8 caracteres.')
      return
    }

    setLoading(true)
    try {
      if (view === 'signup') {
        const { error: authError } = await supabase.auth.signUp({ email, password })
        if (authError) throw authError
        setMessage('Cadastro iniciado! Confira seu e-mail para confirmar sua conta.')
      } else if (view === 'login') {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password })
        if (authError) throw authError
        setMessage('Login realizado com sucesso. Sua área VYORA estará disponível em breve.')
      } else {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin,
        })
        if (authError) throw authError
        setMessage('Enviamos um link de recuperação para seu e-mail, se ele estiver cadastrado.')
      }
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : 'Não foi possível concluir. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }

  const isRecovery = view === 'recovery'
  const isSignup = view === 'signup'

  return (
    <main className="auth-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      <header className="topbar">
        <a className="brand" href="/" aria-label="VYORA início">
          <span className="brand-mark"><span /></span>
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
          <p className="intro-copy">
            Treino, consistência e inteligência trabalhando juntos.
            Entre na sua jornada com a VYORA.
          </p>

          <div className="feature-stack">
            <div className="feature-item">
              <span className="feature-icon"><Activity size={18} /></span>
              <div><strong>Progresso com direção</strong><small>Acompanhe cada conquista da sua jornada.</small></div>
            </div>
            <div className="feature-item">
              <span className="feature-icon"><Fingerprint size={18} /></span>
              <div><strong>Experiência personalizada</strong><small>Uma plataforma pensada para sua evolução.</small></div>
            </div>
          </div>

          <div className="quote-mark">“</div>
          <p className="manifesto">Não é sobre chegar rápido.<br /><span>É sobre evoluir sempre.</span></p>
        </div>

        <div className="form-panel">
          <div className="form-card">
            <div className="form-symbol"><Sparkles size={19} /></div>
            <div className="form-heading">
              <span className="form-kicker">{isRecovery ? 'RECUPERE SEU ACESSO' : isSignup ? 'COMECE SUA JORNADA' : 'BEM-VINDO DE VOLTA'}</span>
              <h2>{isRecovery ? 'Redefinir senha' : isSignup ? 'Crie sua conta' : 'Acesse sua conta'}</h2>
              <p>{isRecovery ? 'Vamos enviar um link para seu e-mail.' : isSignup ? 'Só precisamos do básico para começar.' : 'Entre para continuar sua evolução.'}</p>
            </div>

            <form onSubmit={handleSubmit}>
              <label htmlFor="email">E-mail</label>
              <div className="input-wrap">
                <Mail size={17} />
                <input id="email" type="email" placeholder="seuemail@exemplo.com" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
              </div>

              {!isRecovery && <>
                <label htmlFor="password">Senha</label>
                <div className="input-wrap">
                  <LockKeyhole size={17} />
                  <input id="password" type={showPassword ? 'text' : 'password'} placeholder="Mínimo de 8 caracteres" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={isSignup ? 'new-password' : 'current-password'} minLength={8} required />
                  <button className="visibility-button" type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}>
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </>}

              {isSignup && <>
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
                {loading ? 'Aguarde...' : isRecovery ? 'Enviar link de recuperação' : isSignup ? 'Criar minha conta' : 'Entrar na VYORA'}
                {!loading && <ArrowRight size={17} />}
              </button>
            </form>

            <div className="form-switch">
              {isRecovery ? <>Lembrou sua senha? <button onClick={() => changeView('login')}>Voltar ao login</button></> : isSignup ? <>Já tem uma conta? <button onClick={() => changeView('login')}>Fazer login</button></> : <>Ainda não tem uma conta? <button onClick={() => changeView('signup')}>Criar conta</button></>}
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
