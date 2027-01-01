import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import {
  ArrowRight,
  ArrowUpRight,
  Apple,
  Activity,
  ChevronRight,
  Clock3,
  ImageOff,
  Save,
  Utensils,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  Dumbbell,
  Eye,
  EyeOff,
  LockKeyhole,
  LogOut,
  Mail,
  MapPin,
  Pencil,
  ShieldCheck,
  Sparkles,
  Target,
  UserRound,
  Play,
  Pause,
  Plus,
  Search,
  X,
  TimerReset,
  SkipForward,
} from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'

type View = 'login' | 'signup' | 'recovery' | 'update-password'
type AppTab = 'workouts' | 'nutrition' | 'profile'
type AccountRole = 'student' | 'personal' | 'admin'
type TrainingStatus = 'regular' | 'returning' | 'beginner' | 'never'
type Goal = 'muscle_gain' | 'weight_loss' | 'conditioning' | 'health' | 'other'
type TrainingLocation = 'gym' | 'home' | 'outdoors' | 'other'

type WorkoutExercise = {
  name: string
  sets: number
  reps: string
  restSeconds: number
  instructions: string
}
type WorkoutSession = {
  day: string
  focus: string
  exercises: WorkoutExercise[]
  notes: string
}
type CatalogExercise = { id: string; name: string; muscle_group: string; equipment: string[]; instructions: string | null; image_url: string | null; video_url: string | null }
type GeneratedWorkout = {
  title: string
  objective: string
  sessions: WorkoutSession[]
  safetyNotes: string[]
}

type OnboardingRecord = {
  user_id: string
  training_status: TrainingStatus
  has_personal: boolean
  goal: Goal
  training_days: number
  training_location: TrainingLocation
  wants_ai: boolean
}

type OnboardingForm = {
  training_status: TrainingStatus | ''
  has_personal: 'yes' | 'no' | ''
  goal: Goal | ''
  training_days: string
  training_location: TrainingLocation | ''
  wants_ai: 'yes' | 'no' | ''
}

const roleLabels: Record<AccountRole, string> = {
  student: 'Aluno',
  personal: 'Personal trainer',
  admin: 'Administrador',
}

const statusLabels: Record<TrainingStatus, string> = {
  regular: 'Treino regularmente',
  returning: 'Estou voltando a treinar',
  beginner: 'Sou iniciante',
  never: 'Nunca treinei',
}

const goalLabels: Record<Goal, string> = {
  muscle_gain: 'Ganhar massa muscular',
  weight_loss: 'Emagrecer',
  conditioning: 'Melhorar o condicionamento',
  health: 'Saúde e qualidade de vida',
  other: 'Outro objetivo',
}

const locationLabels: Record<TrainingLocation, string> = {
  gym: 'Academia',
  home: 'Em casa',
  outdoors: 'Ao ar livre',
  other: 'Outro local',
}

const emptyForm: OnboardingForm = {
  training_status: '',
  has_personal: '',
  goal: '',
  training_days: '',
  training_location: '',
  wants_ai: '',
}

type WgerImage = { image: string; license_title?: string; license_author?: string; license_author_url?: string; license_object_url?: string; is_main?: boolean }
type WgerExerciseInfo = { images?: WgerImage[]; results?: { images?: WgerImage[] }[] }
const wgerImageCache = new Map<string, Promise<WgerImage | null>>()

function normalizeExerciseName(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
}

const exerciseAliases: Record<string, string> = {
  'supino reto com barra': 'bench press',
  'supino reto': 'bench press',
  'supino inclinado com halteres': 'incline dumbbell bench press',
  'supino inclinado': 'incline bench press',
  'agachamento livre': 'barbell squat',
  'agachamento': 'squat',
  'levantamento terra': 'deadlift',
  'remada curvada': 'bent over row',
  'puxada alta': 'lat pulldown',
  'desenvolvimento com halteres': 'dumbbell shoulder press',
  'rosca direta': 'barbell curl',
  'rosca alternada': 'alternate dumbbell curl',
  'triceps pulley': 'triceps pushdown',
  'triceps testa': 'lying triceps extension',
  'cadeira extensora': 'leg extension',
  'mesa flexora': 'lying leg curl',
  'panturrilha em pe': 'standing calf raise',
  'elevacao lateral': 'lateral raise',
  'prancha': 'plank',
  'flexao de braco': 'push up',
}

async function findWgerImage(exerciseName: string): Promise<WgerImage | null> {
  const normalized = normalizeExerciseName(exerciseName)
  const searchTerm = exerciseAliases[normalized] ?? exerciseName
  const cacheKey = normalizeExerciseName(searchTerm)
  const cached = wgerImageCache.get(cacheKey)
  if (cached) return cached

  const request = (async () => {
    try {
      // The legacy /exercise/search endpoint no longer provides reliable results.
      // exerciseinfo supports fuzzy name search and returns images in the same response.
      const url = new URL('https://wger.de/api/v2/exerciseinfo/')
      url.searchParams.set('name__search', searchTerm)
      url.searchParams.set('language__code', 'en')
      url.searchParams.set('limit', '5')
      const response = await fetch(url.toString(), { headers: { Accept: 'application/json' } })
      if (!response.ok) return null
      const payload = await response.json() as WgerExerciseInfo
      const exercises = payload.results ?? []
      const images = exercises.flatMap((exercise) => exercise.images ?? [])
      return images.find((image) => image.is_main && image.image) ?? images.find((image) => image.image) ?? null
    } catch {
      return null
    }
  })()
  wgerImageCache.set(cacheKey, request)
  return request
}

function ExerciseImage({ name }: { name: string }) {
  const [catalogMedia, setCatalogMedia] = useState<{ image_url: string | null; video_url: string | null } | null>(null)
  const [match, setMatch] = useState<WgerImage | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    setCatalogMedia(null)
    setMatch(null)
    setFailed(false)

    async function loadMedia() {
      if (supabase) {
        const { data } = await supabase.from('exercise_catalog')
          .select('image_url, video_url')
          .eq('normalized_name', normalizeExerciseName(name))
          .maybeSingle()
        if (!active) return
        if (data?.video_url || data?.image_url) {
          setCatalogMedia(data)
          return
        }
      }

      const image = await findWgerImage(name)
      if (!active) return
      if (image?.image) setMatch(image)
      else setFailed(true)
    }

    void loadMedia()
    return () => { active = false }
  }, [name])

  return (
    <div className="exercise-visual">
      {catalogMedia?.video_url ? <video controls playsInline preload="metadata" poster={catalogMedia.image_url ?? undefined}><source src={catalogMedia.video_url} /></video> : catalogMedia?.image_url ? <img src={catalogMedia.image_url} alt={name} loading="lazy" onError={() => setFailed(true)} /> : match ? <img src={match.image} alt={name} loading="lazy" onError={() => setFailed(true)} /> : <div className="exercise-visual-fallback"><ImageOff size={21} /><span>{failed ? 'Imagem indisponível' : 'Buscando demonstração'}</span></div>}
      {match?.license_title && <small title={match.license_author ? `Imagem: ${match.license_author}` : 'Imagem do catálogo wger'}>
        {match.license_object_url ? <a href={match.license_object_url} target="_blank" rel="noreferrer">{match.license_title}</a> : match.license_title}
        {match.license_author && (match.license_author_url ? <> · <a href={match.license_author_url} target="_blank" rel="noreferrer">{match.license_author}</a></> : ` · ${match.license_author}`)}
      </small>}
    </div>
  )
}

function App() {
  const [view, setView] = useState<View>('login')
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [profileReady, setProfileReady] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [role, setRole] = useState<AccountRole>('student')
  const [onboarding, setOnboarding] = useState<OnboardingRecord | null>(null)
  const [onboardingForm, setOnboardingForm] = useState<OnboardingForm>(emptyForm)
  const [editingOnboarding, setEditingOnboarding] = useState(false)
  const [savingOnboarding, setSavingOnboarding] = useState(false)
  const [onboardingError, setOnboardingError] = useState('')
  const [workout, setWorkout] = useState<GeneratedWorkout | null>(null)
  const [activeWorkout, setActiveWorkout] = useState<GeneratedWorkout | null>(null)
  const [workoutId, setWorkoutId] = useState<string | null>(null)
  const [workoutVersion, setWorkoutVersion] = useState<number | null>(null)
  const [pendingWorkoutVersion, setPendingWorkoutVersion] = useState<number | null>(null)
  const [workoutFeedback, setWorkoutFeedback] = useState('')
  const [generatingWorkout, setGeneratingWorkout] = useState(false)
  const [activatingWorkout, setActivatingWorkout] = useState(false)
  const [workoutError, setWorkoutError] = useState('')
  const [activeTab, setActiveTab] = useState<AppTab>('workouts')
  const [fullName, setFullName] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileSaveMessage, setProfileSaveMessage] = useState('')
  const [completedExercises, setCompletedExercises] = useState<string[]>([])
  const [exerciseCatalog, setExerciseCatalog] = useState<CatalogExercise[]>([])
  const [catalogLoading, setCatalogLoading] = useState(false)
  const [exerciseSearch, setExerciseSearch] = useState('')
  const [showWorkoutEditor, setShowWorkoutEditor] = useState(false)
  const [editingWorkoutDraft, setEditingWorkoutDraft] = useState<GeneratedWorkout | null>(null)
  const [editingSessionIndex, setEditingSessionIndex] = useState(0)
  const [manualWorkoutTitle, setManualWorkoutTitle] = useState('Minha programação')
  const [manualSessionDay, setManualSessionDay] = useState('Dia 1')
  const [manualSessionFocus, setManualSessionFocus] = useState('Treino completo')
  const [suggestionName, setSuggestionName] = useState('')
  const [suggestionMessage, setSuggestionMessage] = useState('')
  const [savingManualWorkout, setSavingManualWorkout] = useState(false)
  const [executionSessionId, setExecutionSessionId] = useState<string | null>(null)
  const [executionWorkout, setExecutionWorkout] = useState<GeneratedWorkout | null>(null)
  const [executionExerciseIndex, setExecutionExerciseIndex] = useState(0)
  const [completedSets, setCompletedSets] = useState<string[]>([])
  const [restRemaining, setRestRemaining] = useState(0)
  const [restRunning, setRestRunning] = useState(false)
  const [executionError, setExecutionError] = useState('')
  const [nutritionName, setNutritionName] = useState('')
  const [nutritionCrn, setNutritionCrn] = useState('')
  const [nutritionPhone, setNutritionPhone] = useState('')
  const [nutritionNotes, setNutritionNotes] = useState('')
  const [nutritionSaving, setNutritionSaving] = useState(false)
  const [nutritionMessage, setNutritionMessage] = useState('')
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

    async function loadAccount() {
      if (!supabase || !session?.user) {
        setProfileReady(true)
        setOnboarding(null)
        setRole('student')
        return
      }

      setProfileReady(false)
      setProfileError('')
      const [{ data: profile, error: profileError }, { data: roleRecord, error: roleError }] = await Promise.all([
        supabase.from('profiles').select('account_type, full_name').eq('id', session.user.id).maybeSingle(),
        supabase.from('user_roles').select('role').eq('user_id', session.user.id).maybeSingle(),
      ])

      if (!active) return

      if (profileError || roleError) {
        setProfileError('Não foi possível carregar os dados da sua conta. Atualize a página para tentar novamente.')
        setProfileReady(true)
        return
      }

      const resolvedRole: AccountRole = roleRecord?.role === 'admin'
        ? 'admin'
        : profile?.account_type === 'personal' ? 'personal' : 'student'
      setRole(resolvedRole)
      setFullName(profile?.full_name ?? '')

      if (resolvedRole === 'student' || resolvedRole === 'admin') {
        const { data, error: onboardingLoadError } = await supabase
          .from('student_onboarding')
          .select('user_id, training_status, has_personal, goal, training_days, training_location, wants_ai')
          .eq('user_id', session.user.id)
          .maybeSingle()

        if (!active) return
        if (onboardingLoadError) {
          setProfileError('Não foi possível carregar seu perfil de treino. Tente atualizar a página.')
        } else {
          setOnboarding(data as OnboardingRecord | null)
          if (data) {
            const { data: savedPlan, error: savedPlanError } = await supabase
              .from('workout_plans')
              .select('id, version, workout_data')
              .eq('user_id', session.user.id)
              .eq('status', 'active')
              .maybeSingle()
            if (!active) return
            if (savedPlanError) {
              setProfileError('Não foi possível carregar seu treino salvo. Atualize a página para tentar novamente.')
            } else if (savedPlan) {
              setActiveWorkout(savedPlan.workout_data as GeneratedWorkout)
              setWorkoutId(savedPlan.id as string)
              setWorkoutVersion(savedPlan.version as number)
            } else {
              setActiveWorkout(null)
              setWorkoutVersion(null)
            }
          } else {
            setActiveWorkout(null)
            setWorkoutVersion(null)
          }
          if (data) {
            setOnboardingForm({
              training_status: data.training_status,
              has_personal: data.has_personal ? 'yes' : 'no',
              goal: data.goal,
              training_days: String(data.training_days),
              training_location: data.training_location,
              wants_ai: data.wants_ai ? 'yes' : 'no',
            })
          }
        }
      }

      setProfileReady(true)
    }

    loadAccount()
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

    if ((view === 'signup' || view === 'update-password') && password !== confirmPassword) {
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

  async function handleOnboardingSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setOnboardingError('')

    if (!supabase || !session?.user) return
    if (!onboardingForm.training_status || !onboardingForm.has_personal || !onboardingForm.goal ||
      !onboardingForm.training_days || !onboardingForm.training_location ||
      (onboardingForm.has_personal === 'no' && !onboardingForm.wants_ai)) {
      setOnboardingError('Responda todas as perguntas para continuar.')
      return
    }

    setSavingOnboarding(true)
    const payload = {
      user_id: session.user.id,
      training_status: onboardingForm.training_status,
      has_personal: onboardingForm.has_personal === 'yes',
      goal: onboardingForm.goal,
      training_days: Number(onboardingForm.training_days),
      training_location: onboardingForm.training_location,
      wants_ai: onboardingForm.has_personal === 'no' && onboardingForm.wants_ai === 'yes',
      updated_at: new Date().toISOString(),
    }

    const { error: saveError } = onboarding
      ? await supabase
        .from('student_onboarding')
        .update({
          training_status: payload.training_status,
          has_personal: payload.has_personal,
          goal: payload.goal,
          training_days: payload.training_days,
          training_location: payload.training_location,
          wants_ai: payload.wants_ai,
          updated_at: payload.updated_at,
        })
        .eq('user_id', session.user.id)
      : await supabase
        .from('student_onboarding')
        .insert(payload)

    if (saveError) {
      setOnboardingError('Não foi possível salvar suas respostas. Confira sua conexão e tente novamente.')
      setSavingOnboarding(false)
      return
    }

    setOnboarding(payload)
    setEditingOnboarding(false)
    setSavingOnboarding(false)
  }

  async function handleGenerateWorkout() {
    if (!supabase || !session?.user) {
      setWorkoutError('Sua sessão expirou. Entre novamente para continuar.')
      return
    }

    setGeneratingWorkout(true)
    setWorkoutError('')
    setWorkout(null)
    setWorkoutId(null)

    try {
      const { data, error: functionError } = await supabase.functions.invoke('generate-workout', {
        method: 'POST',
        body: { feedback: workoutFeedback.trim() },
      })

      if (functionError) {
        let message = 'Não foi possível gerar seu treino neste momento. Tente novamente.'
        const context = (functionError as { context?: Response }).context
        if (context && typeof context.json === 'function') {
          try {
            const payload = await context.json() as { error?: string }
            if (payload.error) message = payload.error
          } catch {
            // Keep the safe fallback message when the response is not JSON.
          }
        }
        throw new Error(message)
      }

      if (!data?.workout || !data?.workoutId || !data?.version) throw new Error('A VYORA AI não retornou um treino válido. Tente novamente.')
      setWorkout(data.workout as GeneratedWorkout)
      setWorkoutId(data.workoutId as string)
      setPendingWorkoutVersion(data.version as number)
    } catch (generationError) {
      setWorkoutError(generationError instanceof Error
        ? generationError.message
        : 'Ocorreu um erro inesperado. Tente novamente.')
    } finally {
      setGeneratingWorkout(false)
    }
  }


  async function handleActivateWorkout() {
    if (!supabase || !workoutId || !workout) return
    setActivatingWorkout(true)
    setWorkoutError('')
    const { error: activationError } = await supabase.rpc('activate_workout', { p_workout_id: workoutId })
    if (activationError) {
      setWorkoutError('Não foi possível substituir seu treino atual. Tente novamente.')
      setActivatingWorkout(false)
      return
    }
    setActiveWorkout(workout)
    setWorkoutVersion(pendingWorkoutVersion)
    setPendingWorkoutVersion(null)
    setWorkout(null)
    setWorkoutId(null)
    setWorkoutFeedback('')
    setActivatingWorkout(false)
  }

  async function handleDiscardWorkout() {
    if (!supabase || !workoutId) {
      setWorkout(null)
      setWorkoutId(null)
      setPendingWorkoutVersion(null)
      return
    }
    const { error: discardError } = await supabase
      .from('workout_plans')
      .delete()
      .eq('id', workoutId)
      .eq('status', 'draft')
    if (discardError) {
      setWorkoutError('Não foi possível descartar a nova versão. Tente novamente.')
      return
    }
    setWorkout(null)
    setWorkoutId(null)
    setPendingWorkoutVersion(null)
    setWorkoutError('')
  }

  function startEditingOnboarding() {

    if (onboarding) {
      setOnboardingForm({
        training_status: onboarding.training_status,
        has_personal: onboarding.has_personal ? 'yes' : 'no',
        goal: onboarding.goal,
        training_days: String(onboarding.training_days),
        training_location: onboarding.training_location,
        wants_ai: onboarding.wants_ai ? 'yes' : 'no',
      })
    }
    setOnboardingError('')
    setEditingOnboarding(true)
  }

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !session?.user) return
    setSavingProfile(true)
    setProfileSaveMessage('')
    const { error: saveError } = await supabase
      .from('profiles')
      .update({ full_name: fullName.trim() || null })
      .eq('id', session.user.id)
    setSavingProfile(false)
    if (saveError) {
      setProfileSaveMessage('Não foi possível salvar seu nome. Tente novamente.')
      return
    }
    setProfileSaveMessage('Perfil atualizado com sucesso.')
  }

  async function handleSignOut() {
    if (!supabase) return
    setLoading(true)
    const { error: signOutError } = await supabase.auth.signOut()
    if (signOutError) setError('Não foi possível encerrar a sessão. Tente novamente.')
    else {
      setRole('student')
      setOnboarding(null)
      setActiveWorkout(null)
      setWorkout(null)
      setWorkoutId(null)
      setWorkoutVersion(null)
      setPendingWorkoutVersion(null)
      setWorkoutFeedback('')
      setEditingOnboarding(false)
      setView('login')
      setPassword('')
      resetFeedback()
    }
    setLoading(false)
  }

  const displayedWorkout = workout ?? activeWorkout
  useEffect(() => {
    if (!supabase || !session?.user) return
    let active = true
    setCatalogLoading(true)
    supabase.from('exercise_catalog').select('id, name, muscle_group, equipment, instructions, image_url, video_url').eq('is_active', true).order('name').limit(300)
      .then(({ data }) => { if (active) setExerciseCatalog((data ?? []) as CatalogExercise[]); if (active) setCatalogLoading(false) }, () => { if (active) setCatalogLoading(false) })
    return () => { active = false }
  }, [session?.user.id])

  useEffect(() => {
    if (!supabase || !session?.user) return
    let active = true
    setNutritionName('')
    setNutritionCrn('')
    setNutritionPhone('')
    setNutritionNotes('')
    supabase.from('nutrition_professionals').select('professional_name, crn, phone, notes').eq('user_id', session.user.id).maybeSingle()
      .then(({ data }) => {
        if (!active || !data) return
        setNutritionName(data.professional_name ?? '')
        setNutritionCrn(data.crn ?? '')
        setNutritionPhone(data.phone ?? '')
        setNutritionNotes(data.notes ?? '')
      })
    return () => { active = false }
  }, [session?.user.id])

  async function saveNutritionProfessional(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !session?.user || !nutritionName.trim()) return
    setNutritionSaving(true)
    setNutritionMessage('')
    const { error: issue } = await supabase.from('nutrition_professionals').upsert({
      user_id: session.user.id,
      professional_name: nutritionName.trim(),
      crn: nutritionCrn.trim() || null,
      phone: nutritionPhone.trim() || null,
      notes: nutritionNotes.trim() || null,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' })
    setNutritionSaving(false)
    setNutritionMessage(issue ? 'Não foi possível salvar. Confira os dados e tente novamente.' : 'Profissional salvo com sucesso.')
  }

  useEffect(() => {
    if (!restRunning || restRemaining <= 0) { if (restRemaining <= 0) setRestRunning(false); return }
    const timer = window.setInterval(() => setRestRemaining((value) => Math.max(0, value - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [restRunning, restRemaining])

  const openWorkoutEditor = (source?: GeneratedWorkout) => {
    const draft = source ? structuredClone(source) : { title: 'Minha programação', objective: 'Treino personalizado', sessions: [{ day: 'Dia 1', focus: 'Treino completo', exercises: [], notes: '' }], safetyNotes: [] }
    setEditingWorkoutDraft(draft)
    setManualWorkoutTitle(draft.title)
    setManualSessionDay(draft.sessions[0]?.day ?? 'Dia 1')
    setManualSessionFocus(draft.sessions[0]?.focus ?? 'Treino completo')
    setEditingSessionIndex(0)
    setExerciseSearch('')
    setShowWorkoutEditor(true)
  }

  const updateEditingSession = (changes: Partial<WorkoutSession>) => {
    setEditingWorkoutDraft((current) => {
      if (!current) return current
      const sessions = [...current.sessions]
      sessions[editingSessionIndex] = { ...sessions[editingSessionIndex], ...changes }
      return { ...current, title: manualWorkoutTitle, sessions }
    })
  }

  const addCatalogExercise = (item: CatalogExercise) => {
    const current = editingWorkoutDraft?.sessions[editingSessionIndex]
    if (!current) return
    updateEditingSession({ exercises: [...current.exercises, { name: item.name, sets: 3, reps: '10-12', restSeconds: 60, instructions: item.instructions ?? 'Execute com controle e mantenha a postura adequada.' }] })
  }

  const addCustomExercise = () => {
    const name = suggestionName.trim()
    const current = editingWorkoutDraft?.sessions[editingSessionIndex]
    if (!name || !current) return
    updateEditingSession({ exercises: [...current.exercises, { name, sets: 3, reps: '10-12', restSeconds: 60, instructions: 'Ajuste a execução conforme orientação profissional.' }] })
  }

  async function submitExerciseSuggestion() {
    if (!supabase || !session?.user || suggestionName.trim().length < 2) return
    const { error: issue } = await supabase.from('exercise_suggestions').insert({ user_id: session.user.id, exercise_name: suggestionName.trim() })
    setSuggestionMessage(issue ? 'Não foi possível enviar a sugestão agora.' : 'Sugestão enviada para avaliação!')
    if (!issue) setSuggestionName('')
  }

  async function saveManualWorkout() {
    if (!supabase || !session?.user || !editingWorkoutDraft) return
    const nextWorkout = { ...editingWorkoutDraft, title: manualWorkoutTitle.trim() || 'Minha programação' }
    if (!nextWorkout.sessions.some((item) => item.exercises.length)) { setWorkoutError('Adicione pelo menos um exercício antes de salvar.'); return }
    setSavingManualWorkout(true)
    setWorkoutError('')
    const { data: latest } = await supabase.from('workout_plans').select('version').eq('user_id', session.user.id).order('version', { ascending: false }).limit(1).maybeSingle()
    const nextVersion = Number(latest?.version ?? 0) + 1
    const { data, error: issue } = await supabase.from('workout_plans').insert({ user_id: session.user.id, version: nextVersion, status: 'draft', workout_data: nextWorkout }).select('id').single()
    setSavingManualWorkout(false)
    if (issue || !data) { setWorkoutError('Não foi possível salvar sua programação. Tente novamente.'); return }
    setWorkout(nextWorkout)
    setWorkoutId(data.id)
    setPendingWorkoutVersion(nextVersion)
    setShowWorkoutEditor(false)
    setActiveTab('workouts')
  }

  async function startWorkoutSession(trainingSession: WorkoutSession) {
    if (!supabase || !session?.user || !displayedWorkout) return
    setExecutionError('')
    const { data, error: issue } = await supabase.from('workout_sessions').insert({ user_id: session.user.id, workout_plan_id: workoutId ?? null, workout_title: displayedWorkout.title, session_day: trainingSession.day, workout_snapshot: { ...displayedWorkout, sessions: [trainingSession] } }).select('id').single()
    if (issue || !data) { setExecutionError('Não foi possível iniciar e salvar esta sessão. Tente novamente.'); return }
    setExecutionWorkout({ ...displayedWorkout, sessions: [trainingSession] })
    setExecutionExerciseIndex(0)
    setCompletedSets([])
    setExecutionSessionId(data.id)
  }

  async function toggleExecutionSet(setIndex: number) {
    if (!supabase || !executionSessionId) return
    const key = executionExerciseIndex + '-' + setIndex
    const next = completedSets.includes(key) ? completedSets.filter((item) => item !== key) : [...completedSets, key]
    setCompletedSets(next)
    await supabase.from('workout_sessions').update({ completed_exercises: next }).eq('id', executionSessionId)
  }

  async function finishWorkoutSession(status: 'completed' | 'abandoned' = 'completed') {
    if (supabase && executionSessionId) await supabase.from('workout_sessions').update({ status, completed_exercises: completedSets, finished_at: new Date().toISOString() }).eq('id', executionSessionId)
    setExecutionSessionId(null)
    setExecutionWorkout(null)
    setRestRemaining(0)
    setRestRunning(false)
  }



  if (!authReady || (session && !profileReady)) {
    return <main className="auth-shell"><div className="loading-screen">Preparando sua experiência VYORA...</div></main>
  }

  if (session && profileReady && profileError) {
    return (
      <main className="auth-shell">
        <header className="topbar">
          <a className="brand" href="/" aria-label="VYORA início"><img className="brand-mark" src="/vyora-logo-original-traced.svg" alt="" /><span>VYORA</span></a>
          <button className="logout-button" type="button" onClick={handleSignOut}><LogOut size={15} /> Sair</button>
        </header>
        <section className="welcome-panel">
          <div className="welcome-icon"><ShieldCheck size={24} /></div>
          <span className="form-kicker">SUA CONTA</span>
          <h1>Não foi possível<br /><span>carregar.</span></h1>
          <p className="intro-copy">{profileError}</p>
        </section>
      </main>
    )
  }

  if (session && profileReady && (role === 'student' || role === 'admin') && (!onboarding || editingOnboarding)) {
    const isFirstOnboarding = !onboarding
    return (
      <main className="auth-shell app-shell">
        <header className="topbar">
          <a className="brand" href="/" aria-label="VYORA início"><img className="brand-mark" src="/vyora-logo-original-traced.svg" alt="" /><span>VYORA</span></a>
          {onboarding && <button className="logout-button" type="button" onClick={() => setEditingOnboarding(false)}><ChevronLeft size={15} /> Voltar ao perfil</button>}
          {!onboarding && <button className="logout-button" type="button" onClick={handleSignOut} disabled={loading}><LogOut size={15} /> Sair</button>}
        </header>

        <section className="onboarding-layout">
          <div className="onboarding-intro">
            <span className="form-kicker">SUA JORNADA COMEÇA AQUI</span>
            <h1>Vamos conhecer<br /><span>você.</span></h1>
            <p>Conte um pouco sobre sua rotina. Assim, a VYORA consegue organizar uma experiência que faça sentido para seus objetivos.</p>
            <div className="onboarding-progress"><span /><span /><span /></div>
            <small>PERFIL INICIAL · 1 DE 1</small>
          </div>

          <form className="onboarding-card" onSubmit={handleOnboardingSubmit}>
            <div className="form-heading">
              <span className="form-kicker">{isFirstOnboarding ? 'PRIMEIRO ACESSO' : 'ATUALIZAR INFORMAÇÕES'}</span>
              <h2>{isFirstOnboarding ? 'Seu perfil de treino' : 'Editar suas respostas'}</h2>
              <p>Leva menos de 2 minutos.</p>
            </div>

            <fieldset className="question-group">
              <legend>1. Como está sua relação com os treinos?</legend>
              <div className="choice-grid">
                {([
                  ['regular', 'Treino regularmente'],
                  ['returning', 'Estou voltando agora'],
                  ['beginner', 'Sou iniciante'],
                  ['never', 'Nunca treinei'],
                ] as [TrainingStatus, string][]).map(([value, label]) => (
                  <label className={onboardingForm.training_status === value ? 'choice-card selected' : 'choice-card'} key={value}>
                    <input type="radio" name="training_status" value={value} checked={onboardingForm.training_status === value} onChange={() => setOnboardingForm({ ...onboardingForm, training_status: value })} />
                    <span>{label}</span><CheckCircle2 size={16} />
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="question-group">
              <legend>2. Você tem acompanhamento de um personal?</legend>
              <div className="choice-grid two-columns">
                <label className={onboardingForm.has_personal === 'yes' ? 'choice-card selected' : 'choice-card'}>
                  <input type="radio" name="has_personal" checked={onboardingForm.has_personal === 'yes'} onChange={() => setOnboardingForm({ ...onboardingForm, has_personal: 'yes', wants_ai: 'no' })} />
                  <span>Sim, tenho personal</span><CheckCircle2 size={16} />
                </label>
                <label className={onboardingForm.has_personal === 'no' ? 'choice-card selected' : 'choice-card'}>
                  <input type="radio" name="has_personal" checked={onboardingForm.has_personal === 'no'} onChange={() => setOnboardingForm({ ...onboardingForm, has_personal: 'no' })} />
                  <span>Não tenho</span><CheckCircle2 size={16} />
                </label>
              </div>
              {onboardingForm.has_personal === 'no' && (
                <div className="ai-question">
                  <div className="ai-question-heading"><Sparkles size={17} /><span>Quer conhecer a IA da VYORA para ajudar na sua jornada?</span></div>
                  <div className="choice-grid two-columns">
                    <label className={onboardingForm.wants_ai === 'yes' ? 'choice-card selected' : 'choice-card'}>
                      <input type="radio" name="wants_ai" checked={onboardingForm.wants_ai === 'yes'} onChange={() => setOnboardingForm({ ...onboardingForm, wants_ai: 'yes' })} />
                      <span>Sim, quero conhecer</span><CheckCircle2 size={16} />
                    </label>
                    <label className={onboardingForm.wants_ai === 'no' ? 'choice-card selected' : 'choice-card'}>
                      <input type="radio" name="wants_ai" checked={onboardingForm.wants_ai === 'no'} onChange={() => setOnboardingForm({ ...onboardingForm, wants_ai: 'no' })} />
                      <span>Talvez depois</span><CheckCircle2 size={16} />
                    </label>
                  </div>
                  <small>Essa escolha não ativa nenhum plano automaticamente.</small>
                </div>
              )}
            </fieldset>

            <fieldset className="question-group">
              <legend>3. Qual é seu principal objetivo?</legend>
              <div className="choice-grid">
                {([
                  ['muscle_gain', 'Ganhar massa muscular'],
                  ['weight_loss', 'Emagrecer'],
                  ['conditioning', 'Melhorar o condicionamento'],
                  ['health', 'Saúde e qualidade de vida'],
                  ['other', 'Outro objetivo'],
                ] as [Goal, string][]).map(([value, label]) => (
                  <label className={onboardingForm.goal === value ? 'choice-card selected' : 'choice-card'} key={value}>
                    <input type="radio" name="goal" value={value} checked={onboardingForm.goal === value} onChange={() => setOnboardingForm({ ...onboardingForm, goal: value })} />
                    <span>{label}</span><CheckCircle2 size={16} />
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="question-group compact-question">
              <label htmlFor="training-days">4. Quantos dias por semana pretende treinar?</label>
              <select id="training-days" value={onboardingForm.training_days} onChange={(event) => setOnboardingForm({ ...onboardingForm, training_days: event.target.value })} required>
                <option value="">Selecione a frequência</option>
                {[1, 2, 3, 4, 5, 6, 7].map((days) => <option key={days} value={days}>{days} {days === 1 ? 'dia' : 'dias'} por semana</option>)}
              </select>
            </div>

            <fieldset className="question-group">
              <legend>5. Onde você costuma ou pretende treinar?</legend>
              <div className="choice-grid two-columns">
                {([
                  ['gym', 'Academia'],
                  ['home', 'Em casa'],
                  ['outdoors', 'Ao ar livre'],
                  ['other', 'Outro local'],
                ] as [TrainingLocation, string][]).map(([value, label]) => (
                  <label className={onboardingForm.training_location === value ? 'choice-card selected' : 'choice-card'} key={value}>
                    <input type="radio" name="training_location" value={value} checked={onboardingForm.training_location === value} onChange={() => setOnboardingForm({ ...onboardingForm, training_location: value })} />
                    <span>{label}</span><CheckCircle2 size={16} />
                  </label>
                ))}
              </div>
            </fieldset>

            {onboardingError && <div className="feedback error-feedback" role="alert">{onboardingError}</div>}
            <button className="submit-button" type="submit" disabled={savingOnboarding}>
              {savingOnboarding ? 'Salvando suas respostas...' : isFirstOnboarding ? 'Concluir meu perfil' : 'Salvar alterações'}
              {!savingOnboarding && <ArrowRight size={17} />}
            </button>
            <p className="onboarding-privacy"><LockKeyhole size={12} /> Suas respostas ficam vinculadas à sua conta e protegidas.</p>
          </form>
        </section>
        <footer className="page-footer"><span>© 2026 VYORA. Todos os direitos reservados.</span><span>FEITO PARA EVOLUIR <span className="footer-dot">●</span></span></footer>
      </main>
    )
  }

  if (session && profileReady && (role === 'student' || role === 'admin') && onboarding && !editingOnboarding) {
    return (
      <main className="auth-shell app-shell vyora-app">
        <header className="topbar">
          <a className="brand" href="/" aria-label="VYORA início"><img className="brand-mark" src="/vyora-logo-original-traced.svg" alt="" /><span>VYORA</span></a>
          <button className="logout-button" type="button" onClick={handleSignOut} disabled={loading}><LogOut size={15} /> Sair</button>
        </header>

        {activeTab === 'workouts' && !executionSessionId && !showWorkoutEditor && (
          <section className={onboarding.wants_ai ? 'trial-layout app-tab-content' : 'app-section-page app-tab-content'}>
            <div className="trial-heading">
              <div className="welcome-icon"><Dumbbell size={24} /></div>
              <span className="form-kicker">{onboarding.wants_ai ? 'SUA ROTINA · VYORA INTELLIGENCE' : 'SUA ROTINA · MINHA PROGRAMAÇÃO'}</span>
              <h1>Seu próximo passo<br /><span>começa aqui.</span></h1>
              <p>Monte sua programação manualmente, personalize uma base ou receba uma sugestão da VYORA AI.</p><div className="manual-workout-actions"><button type="button" className="workout-accept-button" onClick={() => openWorkoutEditor()}><Plus size={15} /> Criar treino manual</button>{activeWorkout && <button type="button" className="workout-discard-button" onClick={() => openWorkoutEditor(activeWorkout)}><Pencil size={14} /> Editar minha base</button>}</div>{onboarding.wants_ai && <>
              <div className="trial-profile-chips">
                <span><Target size={14} /> {goalLabels[onboarding.goal]}</span>
                <span><CalendarDays size={14} /> {onboarding.training_days} {onboarding.training_days === 1 ? 'dia' : 'dias'} por semana</span>
                <span><MapPin size={14} /> {locationLabels[onboarding.training_location]}</span>
              </div>
              <label className="workout-feedback-label" htmlFor="workout-feedback">O que você gostaria de ajustar? <span>OPCIONAL</span></label>
              <textarea id="workout-feedback" className="workout-feedback-input" value={workoutFeedback} onChange={(event) => setWorkoutFeedback(event.target.value.slice(0, 600))} maxLength={600} placeholder="Ex.: quero dar mais atenção aos braços ou trocar exercícios que exigem equipamentos que não tenho." />
              <small className="workout-feedback-count">{workoutFeedback.length}/600 caracteres</small>
              <button className="submit-button trial-generate-button" type="button" onClick={handleGenerateWorkout} disabled={generatingWorkout || activatingWorkout}>
                {generatingWorkout ? 'Preparando nova versão...' : workout ? 'Gerar outra versão' : activeWorkout ? 'Ajustar meu treino' : 'Gerar meu treino'}
                {!generatingWorkout && <Sparkles size={17} />}
              </button>
              {workoutError && <div className="feedback error-feedback" role="alert">{workoutError}</div>}
              <p className="onboarding-privacy"><LockKeyhole size={12} /> O modelo recebe seu perfil de treino e o ajuste solicitado; evite incluir dados pessoais.</p></>}
            </div>

            <div className="trial-content">
              {generatingWorkout && <div className="trial-empty-state"><div className="trial-loader"><Sparkles size={23} /></div><h2>Montando sua programação</h2><p>Estamos organizando as sessões de acordo com seu perfil. Isso pode levar alguns instantes.</p></div>}
              {!generatingWorkout && !displayedWorkout && <div className="trial-empty-state"><div className="trial-empty-icon"><Dumbbell size={25} /></div><span className="form-kicker">SUA PROGRAMAÇÃO</span><h2>Seu treino aparecerá aqui.</h2><p>Quando estiver pronto, você poderá consultar cada sessão, exercícios, séries, repetições e orientações.</p></div>}
              {!generatingWorkout && displayedWorkout && (
                <div className="workout-result">
                  <div className="workout-result-heading">
                    <span className="form-kicker">{workout ? 'NOVA VERSÃO · AGUARDANDO SUA APROVAÇÃO' : `TREINO ATIVO${workoutVersion ? ` · VERSÃO ${workoutVersion}` : ''}`}</span>
                    <h2>{displayedWorkout.title}</h2><p>{displayedWorkout.objective}</p>
                    {workout && <div className="workout-draft-actions"><button type="button" className="workout-accept-button" onClick={handleActivateWorkout} disabled={activatingWorkout}>{activatingWorkout ? 'Salvando...' : 'Usar este treino'}</button><button type="button" className="workout-discard-button" onClick={handleDiscardWorkout} disabled={activatingWorkout}>{activeWorkout ? 'Manter o atual' : 'Descartar versão'}</button></div>}
                  </div>
                  <div className="workout-execution-summary"><CheckCircle2 size={15} /> {completedExercises.length} exercício(s) marcado(s) como concluído(s) nesta visualização.</div>
                  <div className="workout-sessions">
                    {displayedWorkout.sessions.map((trainingSession, index) => (
                      <article className="workout-session-card" key={`${trainingSession.day}-${index}`}>
                        <div className="workout-session-heading"><span className="workout-session-number">0{index + 1}</span><div><span className="detail-label">{trainingSession.day}</span><h3>{trainingSession.focus}</h3></div></div>
                        <div className="workout-exercises">
                          {trainingSession.exercises.map((exercise, exerciseIndex) => (
                            <div className={completedExercises.includes(`${trainingSession.day}-${exercise.name}-${exerciseIndex}`) ? 'workout-exercise workout-exercise-with-image is-completed' : 'workout-exercise workout-exercise-with-image'} key={`${exercise.name}-${exerciseIndex}`}>
                              <ExerciseImage name={exercise.name} />
                              <div className="workout-exercise-details">
                                <div className="workout-exercise-title"><strong>{exercise.name}</strong><span>{exercise.sets} séries · {exercise.reps}</span></div>
                                <p>{exercise.instructions}</p><small><Clock3 size={12} /> Descanso sugerido: {exercise.restSeconds}s</small>
                                <button type="button" className="exercise-complete-button" aria-pressed={completedExercises.includes(`${trainingSession.day}-${exercise.name}-${exerciseIndex}`)} onClick={() => {
                                  const exerciseKey = `${trainingSession.day}-${exercise.name}-${exerciseIndex}`
                                  setCompletedExercises((current) => current.includes(exerciseKey) ? current.filter((item) => item !== exerciseKey) : [...current, exerciseKey])
                                }}>
                                  <CheckCircle2 size={14} /> {completedExercises.includes(`${trainingSession.day}-${exercise.name}-${exerciseIndex}`) ? 'Concluído' : 'Marcar como feito'}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                        <button type="button" className="start-session-button" onClick={() => startWorkoutSession(trainingSession)}><Play size={16} fill="currentColor" /> Iniciar {trainingSession.day}</button>{trainingSession.notes && <p className="workout-session-note">{trainingSession.notes}</p>}
                      </article>
                    ))}
                  </div>
                  {displayedWorkout.safetyNotes.length > 0 && <aside className="workout-safety"><ShieldCheck size={18} /><div><strong>Orientações importantes</strong>{displayedWorkout.safetyNotes.map((note, index) => <p key={index}>{note}</p>)}</div></aside>}
                  <p className="workout-disclaimer">Conteúdo educativo e experimental. Esta sugestão não substitui avaliação individual nem acompanhamento de um profissional de educação física. Interrompa a atividade se sentir dor ou mal-estar.</p>
                  <p className="exercise-image-credit">As imagens e demonstrações serão priorizadas pelo catálogo VYORA.</p>
                </div>
              )}
            </div>
          </section>
        )}


        {showWorkoutEditor && activeTab === 'workouts' && editingWorkoutDraft && (
          <section className="app-section-page app-tab-content workout-editor-page">
            <div className="app-page-heading"><span className="form-kicker">EDITOR DE TREINO</span><h1>Monte sua<br /><span>programação.</span></h1><p>Use o catálogo, personalize os exercícios e salve sua programação.</p></div>
            <div className="workout-editor-card">
              <label>Nome da programação<input value={manualWorkoutTitle} onChange={(event) => setManualWorkoutTitle(event.target.value)} maxLength={100} /></label>
              <div className="editor-session-tabs">{editingWorkoutDraft.sessions.map((item, index) => <button type="button" className={editingSessionIndex === index ? 'active' : ''} key={index} onClick={() => { setEditingSessionIndex(index); setManualSessionDay(item.day); setManualSessionFocus(item.focus) }}>{item.day}</button>)}<button type="button" onClick={() => { const next = [...editingWorkoutDraft.sessions, { day: 'Dia ' + (editingWorkoutDraft.sessions.length + 1), focus: 'Novo treino', exercises: [], notes: '' }]; setEditingWorkoutDraft({ ...editingWorkoutDraft, sessions: next }); setEditingSessionIndex(next.length - 1); setManualSessionDay(next[next.length - 1].day); setManualSessionFocus(next[next.length - 1].focus) }}><Plus size={14} /> Dia</button></div>
              <div className="editor-session-fields"><label>Dia / identificação<input value={manualSessionDay} onChange={(event) => { setManualSessionDay(event.target.value); updateEditingSession({ day: event.target.value }) }} /></label><label>Foco do treino<input value={manualSessionFocus} onChange={(event) => { setManualSessionFocus(event.target.value); updateEditingSession({ focus: event.target.value }) }} /></label></div>
              <div className="editor-exercise-list">{editingWorkoutDraft.sessions[editingSessionIndex]?.exercises.map((item, index) => <div className="editor-exercise-row" key={index}><div className="editor-exercise-main"><strong>{item.name}</strong><div className="editor-exercise-fields"><label>Séries<input type="number" min="1" max="20" value={item.sets} onChange={(event) => updateEditingSession({ exercises: editingWorkoutDraft.sessions[editingSessionIndex].exercises.map((exercise, i) => i === index ? { ...exercise, sets: Math.max(1, Number(event.target.value)) } : exercise) })} /></label><label>Repetições<input value={item.reps} onChange={(event) => updateEditingSession({ exercises: editingWorkoutDraft.sessions[editingSessionIndex].exercises.map((exercise, i) => i === index ? { ...exercise, reps: event.target.value } : exercise) })} /></label><label>Descanso (s)<input type="number" min="0" max="600" value={item.restSeconds} onChange={(event) => updateEditingSession({ exercises: editingWorkoutDraft.sessions[editingSessionIndex].exercises.map((exercise, i) => i === index ? { ...exercise, restSeconds: Math.max(0, Number(event.target.value)) } : exercise) })} /></label></div></div><button type="button" aria-label={'Remover ' + item.name} onClick={() => updateEditingSession({ exercises: editingWorkoutDraft.sessions[editingSessionIndex].exercises.filter((_, i) => i !== index) })}><X size={16} /></button></div>)}</div>
              <div className="catalog-panel"><div className="catalog-heading"><div><span className="form-kicker">CATÁLOGO VYORA</span><h2>Adicionar exercício</h2></div><span>{catalogLoading ? 'Carregando...' : exerciseCatalog.length + ' exercícios'}</span></div><div className="catalog-search"><Search size={16} /><input value={exerciseSearch} onChange={(event) => setExerciseSearch(event.target.value)} placeholder="Buscar por nome ou grupo muscular" /></div>
                <div className="catalog-results">{exerciseCatalog.filter((item) => normalizeExerciseName(item.name + ' ' + item.muscle_group + ' ' + item.equipment.join(' ')).includes(normalizeExerciseName(exerciseSearch))).slice(0, 12).map((item) => <button type="button" className="catalog-result" key={item.id} onClick={() => addCatalogExercise(item)}><span><strong>{item.name}</strong><small>{item.muscle_group} · {item.equipment.join(', ') || 'Sem equipamento definido'}</small></span><Plus size={16} /></button>)}{!catalogLoading && exerciseCatalog.length === 0 && <p className="catalog-empty">O catálogo está sendo preparado. Você já pode adicionar exercícios personalizados abaixo.</p>}</div>
                <div className="custom-exercise-row"><input value={suggestionName} onChange={(event) => setSuggestionName(event.target.value)} placeholder="Não encontrou? Digite um exercício" /><button type="button" onClick={addCustomExercise} disabled={!suggestionName.trim()}><Plus size={15} /> Adicionar</button><button type="button" className="suggest-exercise-button" onClick={submitExerciseSuggestion} disabled={!suggestionName.trim()}>Sugerir à VYORA</button></div>{suggestionMessage && <p className="profile-save-message">{suggestionMessage}</p>}
              </div>
              <div className="editor-footer-actions"><button type="button" className="workout-discard-button" onClick={() => setShowWorkoutEditor(false)}>Cancelar</button><button type="button" className="workout-accept-button" onClick={saveManualWorkout} disabled={savingManualWorkout}>{savingManualWorkout ? 'Salvando...' : 'Salvar como nova versão'}</button></div>
            </div>
          </section>
        )}
        {executionSessionId && executionWorkout && (
          <section className="execution-screen app-tab-content">
            <header className="execution-topbar"><button type="button" className="workout-discard-button" onClick={() => finishWorkoutSession('abandoned')}><X size={15} /> Sair do treino</button><span className="form-kicker">VYORA · MODO DE EXECUÇÃO</span><span className="execution-progress">{executionExerciseIndex + 1} / {executionWorkout.sessions[0].exercises.length}</span></header>
            {(() => {
              const currentExercise = executionWorkout.sessions[0].exercises[executionExerciseIndex]
              if (!currentExercise) return <div className="execution-card"><h2>Treino concluído!</h2><p>Você passou por todos os exercícios desta sessão.</p><button type="button" className="workout-accept-button" onClick={() => finishWorkoutSession('completed')}>Finalizar sessão</button></div>
              return <div className="execution-card"><span className="form-kicker">{executionWorkout.sessions[0].day} · {executionWorkout.sessions[0].focus}</span><h1>{currentExercise.name}</h1><p className="execution-instructions">{currentExercise.instructions}</p><div className="execution-media"><ExerciseImage name={currentExercise.name} /></div><div className="execution-prescription"><div><strong>{currentExercise.sets}</strong><span>SÉRIES</span></div><div><strong>{currentExercise.reps}</strong><span>REPETIÇÕES</span></div><div><strong>{currentExercise.restSeconds}s</strong><span>DESCANSO</span></div></div><div className="execution-set-list">{Array.from({ length: currentExercise.sets }, (_, index) => <button type="button" className={completedSets.includes(executionExerciseIndex + '-' + (index + 1)) ? 'execution-set done' : 'execution-set'} key={index} onClick={() => toggleExecutionSet(index + 1)}><span>Série {index + 1}</span><strong>{completedSets.includes(executionExerciseIndex + '-' + (index + 1)) ? 'Concluída' : 'Marcar série'}</strong></button>)}</div><div className="execution-rest"><div><TimerReset size={18} /><span>Descanso</span><strong>{Math.floor(restRemaining / 60).toString().padStart(2, '0')}:{(restRemaining % 60).toString().padStart(2, '0')}</strong></div><button type="button" onClick={() => { setRestRemaining(currentExercise.restSeconds); setRestRunning(true) }}><Play size={14} /> Iniciar descanso</button>{restRunning && <button type="button" onClick={() => setRestRunning(false)}><Pause size={14} /> Pausar</button>}</div><div className="execution-navigation"><button type="button" className="workout-discard-button" disabled={executionExerciseIndex === 0} onClick={() => setExecutionExerciseIndex((index) => Math.max(0, index - 1))}>Anterior</button><button type="button" className="workout-accept-button" onClick={() => { if (executionExerciseIndex + 1 >= executionWorkout.sessions[0].exercises.length) finishWorkoutSession('completed'); else { setExecutionExerciseIndex((index) => index + 1); setRestRunning(false); setRestRemaining(0) } }}>{executionExerciseIndex + 1 >= executionWorkout.sessions[0].exercises.length ? 'Concluir treino' : 'Próximo exercício'} <SkipForward size={15} /></button></div></div>
            })()}
            {executionError && <p className="feedback error-feedback">{executionError}</p>}
          </section>
        )}
        {activeTab === 'nutrition' && (
          <section className="app-section-page app-tab-content">
            <div className="app-page-heading"><span className="form-kicker">NUTRIÇÃO · SEU ACOMPANHAMENTO</span><h1>Alimente sua<br /><span>evolução.</span></h1><p>Registre o profissional que acompanha sua alimentação. Esse cadastro é opcional e pode ser atualizado quando quiser.</p></div>
            <div className="nutrition-intro-card"><div className="nutrition-icon"><Apple size={24} /></div><div><span className="form-kicker">SEU PROFISSIONAL</span><h2>Nutricionista responsável</h2><p>Guarde as informações de contato do profissional que acompanha você. A VYORA não substitui uma consulta ou prescrição nutricional.</p></div></div>
            <form className="nutrition-professional-form" onSubmit={saveNutritionProfessional}>
              <label>Nome do nutricionista<input value={nutritionName} onChange={(event) => setNutritionName(event.target.value)} maxLength={120} placeholder="Nome completo" required /></label>
              <div className="nutrition-form-grid"><label>CRN (opcional)<input value={nutritionCrn} onChange={(event) => setNutritionCrn(event.target.value)} placeholder="Ex.: CRN-3 00000" maxLength={40} /></label><label>Telefone / contato (opcional)<input value={nutritionPhone} onChange={(event) => setNutritionPhone(event.target.value)} placeholder="(00) 00000-0000" maxLength={40} /></label></div>
              <label>Observações (opcional)<textarea value={nutritionNotes} onChange={(event) => setNutritionNotes(event.target.value)} maxLength={500} placeholder="Informações úteis para seu acompanhamento..." /></label>
              <button className="submit-button" type="submit" disabled={nutritionSaving}>{nutritionSaving ? 'Salvando...' : 'Salvar profissional'} <Save size={16} /></button>
              {nutritionMessage && <p className="profile-save-message" role="status">{nutritionMessage}</p>}
            </form>
            <div className="nutrition-preview-grid"><article className="detail-card"><div className="detail-icon"><Utensils size={18} /></div><span className="detail-label">PRÓXIMA ETAPA</span><strong>Planejamento alimentar</strong></article><article className="detail-card"><div className="detail-icon"><Activity size={18} /></div><span className="detail-label">HÁBITOS</span><strong>Consistência e hidratação</strong></article></div>
          </section>
        )}

        {activeTab === 'profile' && (
          <section className="app-section-page app-tab-content">
            <div className="app-page-heading"><span className="form-kicker">SUA CONTA</span><h1>Seu perfil,<br /><span>suas escolhas.</span></h1><p>Atualize suas informações e mantenha sua rotina alinhada aos seus objetivos.</p></div>
            <div className="profile-editor-card">
              <div className="profile-card-heading"><div className="dashboard-avatar"><UserRound size={24} /></div><div><strong>{fullName.trim() || 'Seu perfil VYORA'}</strong><span>{session.user.email}</span></div></div>
              <form onSubmit={handleSaveProfile} className="profile-name-form">
                <label htmlFor="profile-full-name">Nome completo</label>
                <input id="profile-full-name" value={fullName} onChange={(event) => setFullName(event.target.value)} maxLength={120} placeholder="Como podemos chamar você?" />
                <button className="submit-button" type="submit" disabled={savingProfile}><Save size={16} /> {savingProfile ? 'Salvando...' : 'Salvar nome'}</button>
                {profileSaveMessage && <p className="profile-save-message" role="status">{profileSaveMessage}</p>}
              </form>
              <div className="dashboard-section-title"><Target size={18} /><h2>Perfil de treino</h2></div>
              <div className="profile-facts">
                <div><span>OBJETIVO</span><strong>{goalLabels[onboarding.goal]}</strong></div>
                <div><span>FREQUÊNCIA</span><strong>{onboarding.training_days} {onboarding.training_days === 1 ? 'dia' : 'dias'} por semana</strong></div>
                <div><span>EXPERIÊNCIA</span><strong>{statusLabels[onboarding.training_status]}</strong></div>
                <div><span>LOCAL</span><strong>{locationLabels[onboarding.training_location]}</strong></div>
              </div>
              <button className="edit-profile-button profile-edit-onboarding" type="button" onClick={startEditingOnboarding}><Pencil size={15} /> Editar preferências de treino <ChevronRight size={15} /></button>
            </div>
          </section>
        )}

        <nav className="bottom-navigation" aria-label="Navegação principal">
          <button type="button" className={activeTab === 'workouts' ? 'bottom-nav-item active' : 'bottom-nav-item'} onClick={() => setActiveTab('workouts')}><Dumbbell size={19} /><span>Treinos</span></button>
          <button type="button" className={activeTab === 'nutrition' ? 'bottom-nav-item active' : 'bottom-nav-item'} onClick={() => setActiveTab('nutrition')}><Apple size={19} /><span>Nutrição</span></button>
          <button type="button" className={activeTab === 'profile' ? 'bottom-nav-item active' : 'bottom-nav-item'} onClick={() => setActiveTab('profile')}><UserRound size={19} /><span>Perfil</span></button>
        </nav>
        <footer className="page-footer"><span>© 2026 VYORA. Todos os direitos reservados.</span><span>FEITO PARA EVOLUIR <span className="footer-dot">●</span></span></footer>
      </main>
    )
  }

  if (session && profileReady && (role === 'student' || role === 'admin') && onboarding) {
    return (
      <main className="auth-shell app-shell vyora-app">
        <header className="topbar">
          <a className="brand" href="/" aria-label="VYORA início"><img className="brand-mark" src="/vyora-logo-original-traced.svg" alt="" /><span>VYORA</span></a>
          <button className="logout-button" type="button" onClick={handleSignOut} disabled={loading}><LogOut size={15} /> Sair</button>
        </header>
        {activeTab === 'workouts' && (
          <section className="app-section-page app-tab-content">
            <div className="app-page-heading"><span className="form-kicker">ÁREA DE TREINOS</span><h1>Sua jornada<br /><span>em movimento.</span></h1><p>Este espaço vai reunir seus treinos e orientações de execução.</p></div>
            <div className="nutrition-intro-card"><div className="nutrition-icon"><Dumbbell size={24} /></div><div><span className="form-kicker">ACOMPANHAMENTO</span><h2>{onboarding.has_personal ? 'Seu personal poderá disponibilizar treinos aqui.' : 'Vamos preparar sua área de treinos.'}</h2><p>{onboarding.has_personal ? 'Quando a conexão com profissionais estiver disponível, os treinos enviados pelo seu personal aparecerão nesta área.' : 'Você ainda não ativou a geração de treinos da VYORA AI. É possível atualizar suas preferências no perfil quando quiser.'}</p></div></div>
            <button className="edit-profile-button profile-edit-onboarding" type="button" onClick={startEditingOnboarding}><Pencil size={15} /> Atualizar preferências de treino <ChevronRight size={15} /></button>
          </section>
        )}
        {activeTab === 'nutrition' && (
          <section className="app-section-page app-tab-content">
            <div className="app-page-heading"><span className="form-kicker">NUTRIÇÃO · EM DESENVOLVIMENTO</span><h1>Alimente sua<br /><span>evolução.</span></h1><p>Um espaço para organizar refeições, hábitos e orientações alimentares de forma prática.</p></div>
            <div className="nutrition-intro-card"><div className="nutrition-icon"><Apple size={24} /></div><div><span className="form-kicker">PRÓXIMA ETAPA</span><h2>Seu espaço de nutrição está chegando.</h2><p>Vamos estruturar esta área com planejamento de refeições, registro diário e acompanhamento. As recomendações serão educativas e não substituirão a avaliação de um nutricionista.</p></div></div>
            <div className="nutrition-preview-grid"><article className="detail-card"><div className="detail-icon"><Utensils size={18} /></div><span className="detail-label">REFEIÇÕES</span><strong>Organização do dia a dia</strong></article><article className="detail-card"><div className="detail-icon"><Activity size={18} /></div><span className="detail-label">HÁBITOS</span><strong>Consistência e hidratação</strong></article></div>
          </section>
        )}
        {activeTab === 'profile' && (
          <section className="app-section-page app-tab-content">
            <div className="app-page-heading"><span className="form-kicker">SUA CONTA</span><h1>Seu perfil,<br /><span>suas escolhas.</span></h1><p>Atualize suas informações e mantenha sua rotina alinhada aos seus objetivos.</p></div>
            <div className="profile-editor-card">
              <div className="profile-card-heading"><div className="dashboard-avatar"><UserRound size={24} /></div><div><strong>{fullName.trim() || 'Seu perfil VYORA'}</strong><span>{session.user.email}</span></div></div>
              <form onSubmit={handleSaveProfile} className="profile-name-form"><label htmlFor="profile-full-name">Nome completo</label><input id="profile-full-name" value={fullName} onChange={(event) => setFullName(event.target.value)} maxLength={120} placeholder="Como podemos chamar você?" /><button className="submit-button" type="submit" disabled={savingProfile}><Save size={16} /> {savingProfile ? 'Salvando...' : 'Salvar nome'}</button>{profileSaveMessage && <p className="profile-save-message" role="status">{profileSaveMessage}</p>}</form>
              <div className="dashboard-section-title"><Target size={18} /><h2>Perfil de treino</h2></div>
              <div className="profile-facts"><div><span>OBJETIVO</span><strong>{goalLabels[onboarding.goal]}</strong></div><div><span>FREQUÊNCIA</span><strong>{onboarding.training_days} {onboarding.training_days === 1 ? 'dia' : 'dias'} por semana</strong></div><div><span>EXPERIÊNCIA</span><strong>{statusLabels[onboarding.training_status]}</strong></div><div><span>LOCAL</span><strong>{locationLabels[onboarding.training_location]}</strong></div></div>
              <button className="edit-profile-button profile-edit-onboarding" type="button" onClick={startEditingOnboarding}><Pencil size={15} /> Editar preferências de treino <ChevronRight size={15} /></button>
            </div>
          </section>
        )}
        <nav className="bottom-navigation" aria-label="Navegação principal">
          <button type="button" className={activeTab === 'workouts' ? 'bottom-nav-item active' : 'bottom-nav-item'} onClick={() => setActiveTab('workouts')}><Dumbbell size={19} /><span>Treinos</span></button>
          <button type="button" className={activeTab === 'nutrition' ? 'bottom-nav-item active' : 'bottom-nav-item'} onClick={() => setActiveTab('nutrition')}><Apple size={19} /><span>Nutrição</span></button>
          <button type="button" className={activeTab === 'profile' ? 'bottom-nav-item active' : 'bottom-nav-item'} onClick={() => setActiveTab('profile')}><UserRound size={19} /><span>Perfil</span></button>
        </nav>
        <footer className="page-footer"><span>© 2026 VYORA. Todos os direitos reservados.</span><span>FEITO PARA EVOLUIR <span className="footer-dot">●</span></span></footer>
      </main>
    )
  }

  if (session && profileReady && role !== 'student' && view !== 'update-password') {
    return (
      <main className="auth-shell app-shell">
        <header className="topbar">
          <a className="brand" href="/" aria-label="VYORA início"><img className="brand-mark" src="/vyora-logo-original-traced.svg" alt="" /><span>VYORA</span></a>
          <button className="logout-button" type="button" onClick={handleSignOut} disabled={loading}><LogOut size={15} /> Sair</button>
        </header>
        <section className="welcome-panel">
          <div className="welcome-icon"><ShieldCheck size={24} /></div>
          <span className="form-kicker">ACESSO AUTENTICADO</span>
          <h1>Bem-vindo à<br /><span>VYORA.</span></h1>
          <p className="intro-copy">Sua sessão está ativa e sua conta está protegida.</p>
          <div className="account-summary"><div className="account-avatar"><UserRound size={20} /></div><div><strong>{session.user.email}</strong><small>{roleLabels[role]}</small></div></div>
          <p className="coming-soon">{role === 'admin' ? 'Área administrativa: a estrutura do painel será desenvolvida em uma próxima etapa.' : 'Sua área profissional será desenvolvida em uma próxima etapa.'}</p>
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
