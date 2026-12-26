import { withSupabase } from "npm:@supabase/server@^1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(
  withSupabase({ auth: "user" }, async (req, ctx) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);

    try {
      const userId = ctx.userClaims?.id;
      if (!userId) return json({ error: "Sessão inválida." }, 401);

      let requestBody: { feedback?: unknown } = {};
      try { requestBody = await req.json(); }
      catch { return json({ error: "Solicitação inválida." }, 400); }
      const feedback = typeof requestBody.feedback === "string" ? requestBody.feedback.trim() : "";
      if (feedback.length > 600) return json({ error: "Sua orientação deve ter no máximo 600 caracteres." }, 400);

      const [{ data: profile, error: profileError }, { data: onboarding, error: onboardingError }] =
        await Promise.all([
          ctx.supabase.from("profiles").select("account_type").eq("id", userId).maybeSingle(),
          ctx.supabase
            .from("student_onboarding")
            .select("training_status, has_personal, goal, training_days, training_location, wants_ai")
            .eq("user_id", userId)
            .maybeSingle(),
        ]);

      if (profileError || onboardingError) {
        console.error("Unable to load the authenticated user's VYORA profile.");
        return json({ error: "Não foi possível carregar seu perfil. Tente novamente." }, 500);
      }
      if (!profile || !["student", "admin"].includes(profile.account_type ?? "")) {
        return json({ error: "Esta experiência está disponível para alunos." }, 403);
      }
      if (!onboarding) return json({ error: "Conclua seu cadastro antes de gerar um treino." }, 400);
      if (!onboarding.wants_ai) return json({ error: "A experiência VYORA AI não está ativada no seu perfil." }, 403);
      if (onboarding.has_personal) {
        return json({ error: "Seu cadastro informa que você já possui acompanhamento pessoal. Converse com seu profissional antes de usar este treino experimental." }, 400);
      }

      const apiKey = Deno.env.get("GEMINI_API_KEY");
      if (!apiKey) {
        console.error("GEMINI_API_KEY is not configured.");
        return json({ error: "A integração com a VYORA AI ainda não está configurada." }, 503);
      }

      const [{ data: activePlan, error: activeError }, { data: latestPlan, error: versionError }] =
        await Promise.all([
          ctx.supabase.from("workout_plans").select("workout_data").eq("user_id", userId).eq("status", "active").maybeSingle(),
          ctx.supabase.from("workout_plans").select("version").eq("user_id", userId).order("version", { ascending: false }).limit(1).maybeSingle(),
        ]);
      if (activeError || versionError) return json({ error: "Não foi possível carregar seu treino atual. Tente novamente." }, 500);

      const safeProfile = {
        trainingExperience: onboarding.training_status,
        goal: onboarding.goal,
        sessionsPerWeek: onboarding.training_days,
        trainingEnvironment: onboarding.training_location,
      };

      const prompt = `Você é o motor de geração de treinos da VYORA. Gere uma programação semanal geral e conservadora com base exclusivamente no perfil anônimo abaixo.
Regras:
- Responda em português do Brasil e siga exatamente o JSON schema solicitado.
- Crie exatamente o número de sessões indicado em sessionsPerWeek.
- Ajuste volume e complexidade ao nível de experiência.
- Escolha exercícios compatíveis com o ambiente informado; se for "other", use opções simples e explique alternativas.
- Não faça diagnóstico, não prescreva para lesões/doenças e não prometa resultados.
- Use progressão conservadora, técnica antes de carga e descanso adequado.
- Não invente idade, sexo, peso, limitações ou equipamentos que não foram informados.
- Inclua uma nota clara de que o plano é educativo/experimental e deve ser revisado por profissional de educação física, especialmente em caso de dor, lesão ou condição de saúde.
- Não inclua introdução fora do JSON.

Perfil anônimo:
${JSON.stringify(safeProfile)}`;

      const finalPrompt = prompt + "\n\nTreino atualmente ativo:\n" + JSON.stringify(activePlan?.workout_data ?? null) + "\n\nOrientação do aluno:\n" + (feedback || "Criar uma programação adequada ao perfil, variada em relação ao treino anterior." );
      const geminiResponse = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: finalPrompt }] }],
            generationConfig: {
              temperature: 0.4,
              responseMimeType: "application/json",
              responseSchema: {
                type: "OBJECT",
                properties: {
                  title: { type: "STRING" },
                  objective: { type: "STRING" },
                  sessions: {
                    type: "ARRAY",
                    items: {
                      type: "OBJECT",
                      properties: {
                        day: { type: "STRING" },
                        focus: { type: "STRING" },
                        exercises: {
                          type: "ARRAY",
                          items: {
                            type: "OBJECT",
                            properties: {
                              name: { type: "STRING" },
                              sets: { type: "INTEGER" },
                              reps: { type: "STRING" },
                              restSeconds: { type: "INTEGER" },
                              instructions: { type: "STRING" }
                            },
                            required: ["name", "sets", "reps", "restSeconds", "instructions"]
                          }
                        },
                        notes: { type: "STRING" }
                      },
                      required: ["day", "focus", "exercises", "notes"]
                    }
                  },
                  safetyNotes: { type: "ARRAY", items: { type: "STRING" } }
                },
                required: ["title", "objective", "sessions", "safetyNotes"]
              }
            }
          }),
        },
      );

      if (!geminiResponse.ok) {
        const providerStatus = geminiResponse.status;
        console.error("Gemini request failed with status:", providerStatus);
        if (providerStatus === 429) return json({ error: "A VYORA AI atingiu temporariamente o limite gratuito. Tente novamente mais tarde." }, 429);
        if (providerStatus === 401 || providerStatus === 403) return json({ error: "A autenticação do serviço de IA precisa ser verificada." }, 502);
        return json({ error: "Não foi possível gerar seu treino neste momento." }, 502);
      }

      const providerData = await geminiResponse.json();
      const rawText = providerData?.candidates?.[0]?.content?.parts
        ?.map((part: { text?: string }) => part.text ?? "")
        .join("");
      if (!rawText) return json({ error: "A VYORA AI não retornou um treino válido. Tente novamente." }, 502);

      let workout: any;
      try {
        workout = JSON.parse(rawText);
      } catch {
        return json({ error: "A resposta da VYORA AI veio em formato inválido. Tente novamente." }, 502);
      }

      if (
        typeof workout.title !== "string" ||
        typeof workout.objective !== "string" ||
        !Array.isArray(workout.sessions) ||
        workout.sessions.length !== onboarding.training_days ||
        !Array.isArray(workout.safetyNotes) ||
        workout.sessions.some((session: any) =>
          typeof session.day !== "string" ||
          typeof session.focus !== "string" ||
          !Array.isArray(session.exercises) ||
          session.exercises.length === 0 ||
          session.exercises.some((exercise: any) =>
            typeof exercise.name !== "string" ||
            !Number.isInteger(exercise.sets) ||
            typeof exercise.reps !== "string" ||
            !Number.isInteger(exercise.restSeconds) ||
            typeof exercise.instructions !== "string"
          )
        )
      ) {
        return json({ error: "O treino gerado não passou pela validação. Tente novamente." }, 502);
      }

      const { error: clearDraftsError } = await ctx.supabase
        .from("workout_plans").delete().eq("user_id", userId).eq("status", "draft");
      if (clearDraftsError) return json({ error: "Não foi possível preparar a nova versão. Tente novamente." }, 500);

      const version = (latestPlan?.version ?? 0) + 1;
      const { data: savedDraft, error: saveError } = await ctx.supabase
        .from("workout_plans")
        .insert({ user_id: userId, version, status: "draft", workout_data: workout })
        .select("id, version")
        .single();
      if (saveError || !savedDraft) {
        console.error("Unable to save generated workout draft.");
        return json({ error: "O treino foi gerado, mas não conseguimos salvar a versão. Tente novamente." }, 500);
      }
      return json({ workout, workoutId: savedDraft.id, version: savedDraft.version });
    } catch (error) {
      console.error("Unexpected generate-workout failure:", error instanceof Error ? error.name : "unknown");
      return json({ error: "Ocorreu um erro inesperado ao gerar seu treino." }, 500);
    }
  }),
);
