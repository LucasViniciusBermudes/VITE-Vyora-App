insert into public.exercise_catalog (slug,name,normalized_name,muscle_group,equipment,instructions)
values
('agachamento-livre','Agachamento livre','agachamento livre','pernas',array['barra','rack'],'Mantenha o tronco firme, os pés apoiados e desça dentro de uma amplitude confortável.'),
('leg-press','Leg press','leg press','pernas',array['maquina'],'Controle a descida e evite travar os joelhos na extensão.'),
('cadeira-extensora','Cadeira extensora','cadeira extensora','quadriceps',array['maquina'],'Estenda os joelhos com controle e evite impulso.'),
('mesa-flexora','Mesa flexora','mesa flexora','posterior de coxa',array['maquina'],'Flexione os joelhos sem tirar o quadril do apoio.'),
('levantamento-terra','Levantamento terra','levantamento terra','costas e pernas',array['barra'],'Mantenha a coluna neutra e aproxime a carga do corpo durante o movimento.'),
('supino-reto-barra','Supino reto com barra','supino reto com barra','peito',array['barra','banco'],'Mantenha os pés apoiados e controle a descida da barra até a amplitude confortável.'),
('supino-inclinado-halteres','Supino inclinado com halteres','supino inclinado com halteres','peito',array['halteres','banco'],'Mantenha os punhos alinhados e controle a descida dos halteres.'),
('flexao-bracos','Flexão de braços','flexao de bracos','peito',array['peso corporal'],'Mantenha o corpo alinhado e desça com controle.'),
('crucifixo-maquina','Crucifixo na máquina','crucifixo na maquina','peito',array['maquina'],'Aproxime os braços sem perder o controle e evite excesso de amplitude.'),
('remada-curvada','Remada curvada','remada curvada','costas',array['barra'],'Incline o tronco com coluna neutra e puxe a carga em direção ao abdômen.'),
('puxada-alta','Puxada alta','puxada alta','costas',array['polia'],'Puxe a barra em direção à parte superior do peito sem balançar o tronco.'),
('remada-baixa','Remada baixa','remada baixa','costas',array['polia'],'Mantenha o tronco estável e conduza os cotovelos para trás.'),
('desenvolvimento-halteres','Desenvolvimento com halteres','desenvolvimento com halteres','ombros',array['halteres'],'Empurre os halteres acima da cabeça sem arquear excessivamente a lombar.'),
('elevacao-lateral','Elevação lateral','elevacao lateral','ombros',array['halteres'],'Eleve os braços até uma altura confortável sem usar impulso.'),
('rosca-direta','Rosca direta','rosca direta','biceps',array['barra'],'Mantenha os cotovelos próximos ao tronco e evite balançar o corpo.'),
('rosca-alternada','Rosca alternada','rosca alternada','biceps',array['halteres'],'Alterne os braços mantendo o cotovelo estável.'),
('triceps-pulley','Tríceps pulley','triceps pulley','triceps',array['polia'],'Estenda os cotovelos mantendo-os próximos ao corpo.'),
('panturrilha-em-pe','Panturrilha em pé','panturrilha em pe','panturrilhas',array['maquina'],'Eleve os calcanhares e desça lentamente até uma amplitude confortável.'),
('prancha','Prancha','prancha','abdomen',array['peso corporal'],'Mantenha o corpo alinhado e contraia o abdômen sem prender a respiração.'),
('abdominal-crunch','Abdominal crunch','abdominal crunch','abdomen',array['peso corporal'],'Eleve o tronco levemente usando a musculatura abdominal, sem puxar o pescoço.')
on conflict (slug) do nothing;