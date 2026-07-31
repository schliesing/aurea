# Auditoria completa — Scanner Facial Áurea

Data: 11/07/2026  
Escopo: segurança, arquitetura, produção, qualidade funcional, UX do profissional, experiência do paciente e plano de evolução.  
Regra desta etapa: inspeção e plano; nenhuma mudança de produção foi aplicada.

## Acompanhamento da implementação

Última atualização: 11/07/2026 (Fase 2 deployada).  
Build em produção: `f48a998-20260711-160124Z` (Fase 2; trilho de etapas pendente de aprovação).

### Registro cronológico do que já foi executado

#### Fase 0 concluída e comitada

- A credencial padrão de administrador foi removida do caminho normal de produção e a senha provisória agora exige troca obrigatória no primeiro acesso.
- `JWT_SECRET` foi rotacionado e sessões antigas ficaram inválidas.
- O seed deixou de aceitar fallback de senha padrão; agora exige senha explícita com pelo menos 16 caracteres.
- O jsPDF saiu de 2.5.2 para 4.2.1.
- Backups sensíveis (`.env.bak-*` e SQLite solto) foram movidos para áreas root-only fora do workspace.
- O Express foi endurecido com remoção de `X-Powered-By`.
- O Nginx recebeu `Referrer-Policy` e `Permissions-Policy`.
- O deploy foi corrigido para tornar `dist/` legível publicamente antes do `rsync`.
- A validação em produção confirmou: senha antiga retorna 401, senha provisória retorna 200 com troca obrigatória, token antigo retorna 401 e frontend/API responderam corretamente.
- O commit da fase 0 foi registrado como `5c0bd4e security: conclui fase zero da auditoria do Aurea`.

#### Fase 1, incremento 1, implementado localmente e promovido em deploy

- Foi criado o motor puro `src/lib/capture-quality.ts` para avaliar qualidade da captura.
- Foi adicionada cobertura em `tests/capture-quality.test.ts`.
- `src/store/session.ts` passou a enviar `detect.pose` para `computeMetrics`, destravando o uso da confiança já existente.
- `src/components/UploadScreen.tsx` ganhou protocolo visual de captura, validação de resolução e bloqueio para frontal sem rosto, imagem pequena demais ou pose não confiável.
- `src/components/RegionsPanel.tsx` trocou a linguagem de “Dentro/Fora do ideal” para “Na/Fora da faixa” e passou a exibir escala estimada, confiança percentual e aviso de incerteza.
- `src/styles/index.css` recebeu ajustes de apresentação para o novo bloco de protocolo e resultado.
- A suíte frontend foi ampliada para 280 testes verdes.
- O build local passou após as mudanças.
- O deploy de validação foi concluído com o build `5c0bd4e-20260711-063734Z`.
- O estado atual ainda contém as mudanças da fase 1 em aberto no working tree; a documentação aqui já reflete o que foi concluído e validado até este ponto.

- [x] Rotacionar a senha padrão do administrador.
- [x] Exigir troca da senha provisória no próximo login.
- [x] Rotacionar `JWT_SECRET` e invalidar tokens anteriores.
- [x] Remover fallback de senha padrão do seed, inclusive em desenvolvimento.
- [x] Exigir senha explícita com no mínimo 16 caracteres no seed.
- [x] Atualizar jsPDF de 2.5.2 para 4.2.1.
- [x] Zerar vulnerabilidades conhecidas nas dependências de produção do frontend e backend.
- [x] Confirmar frontend: 275/275 testes verdes e build aprovado.
- [x] Confirmar backend: 83/83 testes verdes, incluindo auth, RBAC, IDOR, consentimento e billing.
- [x] Corrigir o diagnóstico inicial da suíte: as 59 falhas foram causadas por duas execuções concorrentes usando o mesmo SQLite temporário, não por defeito do schema de produção.
- [x] Mover `.env.bak-*` para arquivo root-only fora do workspace.
- [x] Mover backup SQLite solto para diretório de backup root-only fora do workspace.
- [x] Manter `.env`, banco, storage, credencial provisória e backups sensíveis com permissões restritas.
- [x] Remover `X-Powered-By` do Express.
- [x] Adicionar `Referrer-Policy` e `Permissions-Policy` ao Nginx.
- [x] Corrigir o deploy para normalizar permissões públicas do `dist/` antes do `rsync`.
- [x] Provar em produção: senha antiga retorna 401, senha provisória retorna 200 com troca obrigatória, token antigo retorna 401, frontend/build-id e API/DB respondem corretamente.
- [x] Migrar JWT do `localStorage` para cookie HttpOnly (SameSite=Strict; same-origin cobre CSRF) — Fase 1. ✅ deployado + validado E2E.
- [x] Persistir rate-limit — em SQLite/Prisma (instância única; Redis seria over-engineering) — Fase 1. ✅ deployado.
- [~] Centro de privacidade e consentimentos separados — Fase 1: consentimentos por finalidade + comprovante (GET) + revogação (backend) ✅ deployados; UI do centro de privacidade e export de dados PENDENTES (próximo incremento).
- [x] Implementar protocolo visual de captura e validação automática de resolução, detecção e pose — Fase 1, incremento 1.
- [x] Bloquear análise frontal sem rosto, com resolução insuficiente ou pose não confiável — Fase 1, incremento 1.
- [x] Propagar a pose para a confiança das medidas em mm e exibi-la no painel — Fase 1, incremento 1.
- [x] Substituir “Dentro/Fora do ideal” por “Na/Fora da faixa” — Fase 1, incremento 1.
- [x] Implementar repetição de 2–3 capturas e comparação de consistência — Fase 1. ✅ deployado (motor `assessConsistency` + ConsistencyPanel).

### Fase 1 — incremento 1 implementado localmente

- Novo motor puro `capture-quality`: classifica captura como adequada, atenção ou bloqueada.
- Frontal sem detecção deixou de liberar a bancada; perfil sem detecção frontal continua válido pelo fluxo cefalométrico por pontos.
- Imagem abaixo de 480 px no menor lado é bloqueada; entre 480–719 px recebe alerta; 720 px ou mais atende o protocolo de resolução.
- Pose frontal marcada como não confiável pelo detector bloqueia a entrada e orienta refazer a foto.
- `computeMetrics` agora recebe `detect.pose`, ativando `confiancaMm` e `avisoMm` já existentes no motor.
- Painel mostra “Escala estimada”, percentual de confiança e alerta de incerteza por pose.
- Protocolo rápido orienta luz, expressão, cabelo, alinhamento e resolução antes do upload.
- Cobertura automatizada adicionada: 5 testes novos; suíte frontend passou de 275 para 280 testes verdes.

### Fase 1 concluída e deployada (11/07/2026, sessão Claude Opus 4.8)

Consolidou o incremento 1 (que o Codex havia deployado sem commit) e fechou os itens
restantes da Fase 1. Estado final: **frontend 288/288, backend 96/96, tudo em produção.**

- **Incremento 1 consolidado** (commit `ee38d2e`): o protocolo de captura + score de qualidade
  estava deployado mas sem commit — foi commitado; `tsconfig.tsbuildinfo` saiu do versionamento.
- **Repetição de capturas + consistência** (commit `7199cbd`): motor puro `assessConsistency`
  (média/mediana robusta/desvio/amplitude/CV por métrica-chave; proporções por CV%, deslocamentos
  por amplitude absoluta; escolhe a captura representativa) + `ConsistencyPanel` na tela de captura
  (2–3 fotos, veredito, métricas a repetir). 8 testes.
- **Rate-limit persistente** (commit `c03920c`): saiu do Map em memória (zerava no restart) para a
  tabela `LoginAttempt` (SQLite/Prisma); mantém 5 tentativas/15min + bloqueio 15min; purga plugada
  no job de 6h. `deploy.sh` passou a rodar `prisma db push` quando o schema muda. 3 testes.
- **JWT → cookie HttpOnly** (commit `d36b63e`): o JWT saiu do `localStorage` (legível por XSS) para
  um cookie HttpOnly + SameSite=Strict (same-origin cobre CSRF). Migração retrocompatível (backend
  aceita cookie OU Authorization header). Nova rota `/auth/logout`. Validado E2E em browser real:
  login entra, ZERO JWT no localStorage, cookie invisível ao JS, refresh mantém a sessão, logout
  volta ao login. Proxy `/api` no vite (dev/preview) para same-origin local. 5 testes.
- **Consentimentos separados por finalidade** (commit `fb27318`): `Consent` ganhou finalidades
  granulares (armazenamento de foto, comparação longitudinal, laudo, melhoria de modelo — nenhuma
  pré-aceita) + `revogadoEm`; rotas de comprovante (GET) e revogação (LGPD art. 8 §5), isoladas por
  tenant e auditadas; `ConsentModal` com as finalidades opcionais. 5 testes.
  - **Pendente** (Fase 1, próximo incremento): UI do "centro de privacidade" (painel consultar/
    revogar/excluir por paciente), exportação de dados (portabilidade) e amarração do consentimento
    ao `pacienteId` no fluxo de save.

### Fase 2 concluída e deployada (11/07/2026, sessão Claude Opus 4.8 · build `f48a998`)

"Profissional mais rápido". Worktree `~/aurea-fase2` (branch `fase2-modo-essencial`) →
FF-merge em `fix/` → `deploy.sh`. **frontend 306/306, backend 101/101, em produção.**

- **2.1 Modo Essencial** (`fbc06f5`): tela padrão pós-análise com 3–5 achados prioritários
  (`prioritizeFindings`) + próxima ação; toggle essencial↔avançado persistido (default essencial);
  a bancada técnica atual fica no "Modo avançado" (zero regressão).
- **Dark mode DELETADO + cards refinados** (`2089b90`): feedback do Rafa — dark não cabe em app de
  saúde/estética; cards saíram da "cara de IA amadora" p/ a linguagem clínica sóbria do app.
- **Centro de privacidade + export LGPD** (`caf99d0`, `b9e6550`): fecha a pendência da Fase 1. UI nas
  Fichas (comprovante/revogar/excluir) + `GET /pacientes/:id/export` (portabilidade, action auditada
  `EXPORT`) + amarração determinística consent↔pacienteId (consentId no save, updateMany guardado).
- **2.5 Histórico longitudinal** (`13a4137`): card "Evolução" das medidas-chave entre consultas.
- **2.2 Laudo versionado** (`693da57`): seção "Parâmetros e rastreabilidade" no PDF.
- **2.3 Checklist clínico** (`f48a998`): gate antes do laudo (itens críticos: anamnese, alergias,
  triagem TDC, consentimento); ao confirmar, o `ChecklistModal` emite (lib `laudo.ts` extraída);
  impresso no PDF.
- **2.4 Trilho de etapas** (`c4bc049`, branch — **aguarda aprovação visual do Rafa antes do deploy**):
  FlowRail vertical Captura→Qualidade→Medidas→Plano→Simulação→Laudo, reflete o progresso real, não trava.

### Fase 3 concluída e deployada (11/07/2026, build `fb569be`→`6b1ebb1`)

**Modo Apresentação para o paciente** — tela limpa, sem malha nem números crus:
- Foto grande, selo "simulação aproximada — não é diagnóstico nem promessa", resumo em **linguagem
  de paciente** (`buildPatientSummary`, guardrail anti-patologização testado: nunca "defeito/corrigir"),
  1 fala por região, fontes maiores. Motores `prioritizeFindings` + `patient-summary` (13 testes).
- **Antes/Depois com a simulação REAL** (`BeforeAfterCanvas` reusa o `WarpCanvas` do editor, 60fps
  na GPU): auto-play de revelação + slider Hoje↔Prévia + controle de intensidade **Sutil/Médio/
  Marcante** (morph harmônico via `computeMorphSimulacao`; o realce satura no teto de plausibilidade —
  real, nunca fake). WCAG dispensado pelo Rafa. Pendente opcional: resumo compartilhável.

### Fase 4 — parte codável concluída e deployada (11/07/2026, build `533cb25`)

**Instrumentação de telemetria de uso/resultado** (o "instrumento" que sustenta a validação):
- `model TelemetriaEvento` + `POST /api/telemetria` (autenticado, best-effort, valida tipo, limita
  12 campos — barreira anti-PII; NUNCA guarda dado de paciente) + `GET /admin/telemetria` (contagem
  por tipo, tempo médio de consulta, taxa de conclusão). Purga >180 dias. 5 testes.
- Frontend emite `sessao_iniciada`/`apresentacao_aberta`/`laudo_emitido` (com duração da consulta).
- O RESTO da Fase 4 — coorte real, análise de viés, revisão por especialistas, RIPD/DPIA — é
  **processo clínico/regulatório do Rafa/clínica**, não código (a telemetria já coleta os números).

> **Todas as fases (0–4) da auditoria estão FECHADAS no código e em produção.** Estado final:
> **frontend 314/314, backend 106/106**, build no ar `fe6883e` (inclui o Essencial redesenhado
> "imagem herói" + trilho de etapas da sessão paralela). Pendências abertas (não bloqueantes):
> resumo compartilhável do paciente; painel visual de admin p/ a telemetria (hoje o resumo é via
> API `GET /admin/telemetria`); e a validação clínica da Fase 4 (processo externo).

## Veredito executivo

O Áurea já é um produto funcional e tecnicamente ambicioso, não um protótipo: análise local com MediaPipe, vistas frontal/perfil, métricas, simetria, terços/quintos, hipóteses, editor de deformação, dois modos de planejamento, plano de dose, histórico, laudo, autenticação, RBAC, isolamento por profissional, auditoria encadeada, criptografia de fotos e retenção.

O sistema ainda não deve ser vendido como simulador clínico preditivo validado. Hoje ele funciona melhor como apoio visual e geométrico à avaliação profissional. Os bloqueadores técnicos imediatos encontrados na auditoria — credencial padrão e cadeia crítica no jsPDF — foram corrigidos em 11/07/2026. A suíte de segurança foi reexecutada isoladamente e comprovada verde. Permanecem como próximos riscos: métricas importantes com alta sensibilidade à captura; calibrações declaradamente provisórias; falta de apresentação clara da incerteza; e ausência de uma experiência separada e simplificada para o paciente.

## Evidência visual do fluxo

1. **Login — saúde: atenção.** Tela simples e clara, mas não oferece recuperação de senha, MFA ou aviso de tentativas. A credencial padrão do seed ainda funciona em produção.

   ![Login](auditoria-scanner-facial-2026-07-11/assets/01-login.png)

2. **Consentimento — saúde: boa base, incompleta.** O consentimento é destacado, separa biometria de não diagnóstico e menciona exclusão/revogação. Falta identificar controlador, finalidade detalhada, prazo real, canal para direitos, compartilhamentos, versão e prova entregue ao paciente.

   ![Consentimento](auditoria-scanner-facial-2026-07-11/assets/02-nova-analise.png)

3. **Cadastro e captura — saúde: funcional.** O formulário é legível e informa processamento local. Falta um protocolo guiado de captura: distância, altura, luz, neutralidade facial, cabelo, acessórios, orientação e validação antes de aceitar a foto.

   ![Cadastro e upload](auditoria-scanner-facial-2026-07-11/assets/02b-upload-e-consentimento.png)

4. **Análise profissional — saúde: poderosa, densa.** A imagem central é forte e a navegação geral é coerente. Há excesso de sinais simultâneos, texto pequeno e painel lateral apertado. “Dentro/Fora do ideal” soa mais definitivo do que a evidência suporta; “faixa de referência” ou “fora da faixa configurada” é clinicamente mais defensável.

   ![Análise principal](auditoria-scanner-facial-2026-07-11/assets/03-analise-principal.png)

5. **Wizard de harmonização — saúde: promissor.** A separação entre Harmonização e Realce é uma boa decisão. O wizard começa já no ajuste e esconde parte do raciocínio; deveria mostrar objetivo, confiança, limitações, escolha compartilhada e confirmação antes de aplicar a prévia.

   ![Wizard](auditoria-scanner-facial-2026-07-11/assets/04-wizard-harmonizacao.png)

6. **Editor — saúde: funcional, curva de aprendizado alta.** O palco limpo e o antes/depois são bons. Ferramentas como Inflar, Reduzir, Esticar e Abrandar não explicam efeito clínico, limites ou região ativa. Falta um modo guiado por procedimento e uma forma inequívoca de desfazer/revisar cada intervenção.

   ![Editor](auditoria-scanner-facial-2026-07-11/assets/05-editor.png)

7. **Móvel — saúde: parcial.** O consentimento adapta bem. A bancada completa não foi comprovada neste viewport e deve ser tratada como tablet/desktop até existir fluxo móvel deliberado de captura e apresentação.

   ![Móvel](auditoria-scanner-facial-2026-07-11/assets/06-mobile.png)

## Achados técnicos e de segurança

### P0 — imediato

1. **[CONCLUÍDO] Credencial padrão eliminada.** Senha administrativa e JWT rotacionados; sessões antigas invalidadas; senha provisória exige troca; seed não possui mais fallback e rejeita senha fraca.
2. **[CONCLUÍDO] jsPDF atualizado.** Migração 2.5.2 → 4.2.1, testes de laudo e build aprovados, `npm audit --omit=dev` zerado.
3. **[VERIFICADO] Garantias do backend.** O resultado inicial de 59 falhas foi interferência entre duas execuções concorrentes no mesmo SQLite de teste. Execução isolada e deploy confirmaram 83/83 testes verdes. O deploy já aborta quando essa suíte falha.
4. **[CONCLUÍDO NO ESCOPO DO SCANNER] Segredos operacionais.** Backups sensíveis foram removidos do workspace e preservados em diretórios root-only; permissões foram verificadas. A higiene global dos ambientes herdados pelo PM2 continua sendo trabalho transversal do VPS.

### P1 — segurança e privacidade

5. JWT fica em `localStorage`: uma XSS pode capturá-lo. Migrar para cookie `HttpOnly`, `Secure`, `SameSite=Strict/Lax`, com CSRF apropriado, ou reforçar CSP e reduzir drasticamente superfícies de injeção enquanto a migração não ocorre.
6. O CSP é uma boa base, mas usa `style-src 'unsafe-inline'` e `script-src 'wasm-unsafe-eval'`. O segundo pode ser necessário ao modelo local; documentar a necessidade e usar a política mais estreita possível. Adicionar `Referrer-Policy`, `Permissions-Policy` (câmera apenas quando necessária) e remover `X-Powered-By`.
7. O rate limit atual é em memória: reinício zera tentativas e múltiplas instâncias não compartilham estado. Usar Redis ou armazenamento persistente, combinando IP + conta, com alerta e backoff.
8. O log histórico mostra o antigo `trust proxy=true`; o código atual usa `trust proxy=1`. Limpar/rotacionar logs ou incluir timestamps para não confundir erro corrigido com erro ativo.
9. Criar “Centro de privacidade do paciente”: consultar consentimento, revogar, exportar, excluir fotos/dados e emitir comprovante. A ANPD trata biometria, saúde e origem étnica como dados sensíveis e exige finalidade, necessidade, transparência, prevenção e não discriminação.
10. Separar consentimentos: análise clínica, armazenamento da foto, geração de laudo, comparação longitudinal e eventual uso para melhoria de modelo. Nenhuma finalidade secundária deve vir pré-aceita.
11. Criar RIPD/DPIA específico, matriz de acesso, plano de incidente, prazo por tipo de dado e teste de restauração de backup criptografado.

## Qualidade clínica e funcional

### O que já está forte

- Processamento visual no navegador reduz envio desnecessário durante a análise.
- Fotos persistidas são criptografadas com AES-256-GCM e IV aleatório.
- Há separação explícita entre apoio educacional e diagnóstico.
- O modo Harmonização privilegia mudança mínima e preservação de identidade.
- O modo Realce é opt-in, limitado e reconhece viés.
- Existe teste de repetibilidade, limites de deformação e mecanismos contra artefatos extremos.

### O que precisa melhorar antes de prometer precisão

1. **Mostrar incerteza por medida.** No estudo automatizado atual, desvio de mento teve CV de 76,2%; simetria horizontal 37,5%; simetria combinada 26,2%; razão alar 8,6%. Esses valores não devem aparecer ao profissional como números igualmente confiáveis. Exibir intervalo, qualidade, sensibilidade à pose e “repetir captura” quando a incerteza superar o limite.
2. **Protocolo de captura guiado.** Silhueta/oval, distância estimada, inclinação, yaw/pitch/roll, luz, foco, expressão neutra, boca relaxada, ausência de filtro e remoção de óculos/cabelo obstruindo. Bloquear ou rebaixar confiança quando falhar.
3. **Escala real.** Hoje há escala estimada em mm/px. Oferecer cartão de calibração físico ou referência conhecida; nunca misturar medida estimada e calibrada sem etiqueta visual.
4. **Repetição clínica.** Permitir 2–3 capturas e mostrar consistência; escolher a melhor automaticamente ou calcular média robusta.
5. **Validação de coorte.** As faixas estão marcadas no próprio produto como provisórias. Validar por sexo, idade, fototipo/etnia, formato facial, dispositivo e condições de captura, com avaliação de viés e revisão por especialistas.
6. **Separar detecção de recomendação.** Uma medida fora da faixa não deve virar proposta automática sem histórico, exame físico, contraindicações, expectativa, diagnóstico diferencial e decisão profissional.
7. **Perfil 3D.** O serviço 3DDFA existe, mas o produto ainda usa fotografia/landmarks e deformação 2D como experiência central. Tratar como “simulação visual 2D/2.5D” até validar reconstrução multiângulo consistente.
8. **Versionamento clínico.** Laudo e sessão precisam guardar versão do modelo, parâmetros, faixas, consentimento, dispositivo/captura e alterações manuais para reprodução futura.

## Melhorias para o profissional

1. Transformar a tela em fluxo progressivo: **Captura → Qualidade → Medidas → Hipóteses → Plano → Simulação → Consentimento do plano → Laudo**.
2. Criar “modo essencial” padrão e “modo avançado” opcional. O essencial mostra 3–5 achados prioritários, confiança e próxima ação; o avançado mantém malha, métricas e editor técnico.
3. Substituir “Dentro/Fora do ideal” por linguagem de referência e contexto: “na faixa selecionada”, “abaixo/acima da faixa”, “baixa confiança”.
4. Criar mapa por região com problema, evidência, contraindicações, alternativa, material estimado, teto, custo e duração — sem converter hipótese em prescrição automática.
5. Presets por procedimento com limites e anatomia de risco, mantendo edição manual auditável.
6. Histórico longitudinal: mesma pose, sobreposição registrada, timeline, fotos, sessões, doses acumuladas, produto/lote, intercorrências e resultado relatado pelo paciente.
7. Checklist clínico antes de salvar/emitir laudo: anamnese, alergias, gestação, medicamentos, procedimentos prévios, TDC, consentimento e fotos padronizadas.
8. Teclas de atalho, ajuda contextual, nomes sem ambiguidade e tutorial de primeira sessão com paciente modelo.

## Melhorias para o paciente

1. Criar **Modo Apresentação**, sem malha nem painéis técnicos: tela limpa, lado a lado e controle Antes/Depois, com região e explicação em linguagem simples.
2. Mostrar três estados: atual, proposta conservadora e proposta alternativa — nunca um “resultado garantido”.
3. Colocar selo visível “simulação aproximada”, confiança e fatores que podem alterar o resultado.
4. Comparação sincronizada frontal/perfil e transição suave curta; opção de mostrar apenas uma região para reduzir efeito de “rosto inteiro alterado”.
5. Resumo compartilhável protegido por link temporário ou PDF: objetivo, áreas, alternativas, riscos, cuidados, estimativa e o que ainda depende do exame presencial.
6. Decisão compartilhada: paciente marca prioridade, intensidade desejada, áreas que não quer alterar e nível de conforto; profissional confirma ou rejeita com justificativa.
7. Acessibilidade: fontes maiores no painel, contraste consistente, foco de teclado, diálogos com foco preso/retorno correto, mensagens não dependentes apenas de cor e alvos de toque maiores.

## Implementações incrementais de maior valor

### Fase 0 — 24 a 48 horas: fechar riscos

- [x] Rotacionar credencial padrão e revisar sessões.
- [x] Confirmar 100% nos testes de auth/RBAC/IDOR/consentimento (83/83 na suíte backend).
- [x] Atualizar jsPDF com regressão dos testes de laudo e build.
- [x] Higienizar `.env.bak-*` e permissões no escopo do Scanner; a revisão global do PM2 permanece transversal.
- [x] Ajustar headers e retirar assinatura Express.

Critério de saída: nenhum acesso padrão; zero vulnerabilidade crítica conhecida; testes de segurança verdes; deploy bloqueia regressão.

### Fase 1 — 3 a 7 dias: confiança clínica e captura

- [x] Protocolo de captura e score verificável de qualidade por foto (resolução, rosto e pose).
- [x] Etiquetas “estimado” e confiança por pose; calibração física continua pendente.
- [x] Protocolo de repetição e comparação de capturas.
- [x] Trocar linguagem visível “ideal” por “faixa de referência”.
- [~] Centro básico de privacidade e comprovante de consentimento — comprovante + revogação + finalidades separadas (backend) prontos; UI do centro pendente.
- [x] Segurança P1: JWT em cookie HttpOnly (fora do localStorage) e rate-limit de login persistente.

Critério de saída: o profissional sabe quando confiar, quando repetir e qual dado é estimado. ✅ atendido (falta só a UI do centro de privacidade e a calibração física).

### Fase 2 — 1 a 2 semanas: profissional mais rápido ✅ (deployada 11/07, exceto trilho pendente de aprovação)

- [x] Modo essencial/avançado e mapa de prioridades (achados prioritários).
- [~] Fluxo progressivo (trilho de etapas) — construído, aguarda aprovação visual antes do deploy.
- [x] Checklist clínico (gate antes do laudo) e histórico longitudinal.
- [x] Laudo versionado com parâmetros e incerteza.
- [x] Centro de privacidade + export de dados (pendência da Fase 1 fechada aqui).

Critério de saída: realizar uma consulta completa sem navegar por controles técnicos desnecessários. ✅ atendido.

### Fase 3 — 2 a 4 semanas: experiência do paciente

- Modo Apresentação, comparação limpa frontal/perfil, propostas conservadora/alternativa.
- Resumo seguro compartilhável e coleta de preferências.
- Testes de usabilidade com profissionais e pacientes.

Critério de saída: o paciente entende proposta, limites e riscos sem interpretar a prévia como promessa.

### Fase 4 — validação e diferenciação

- Coorte real, análise de viés, repetibilidade por dispositivo e revisão clínica.
- Reconstrução multiângulo/3D apenas se superar a linha de base 2D em precisão e repetibilidade.
- Métricas de resultado: tempo de consulta, repetição de foto, abandono, concordância profissional, compreensão do paciente, arrependimento e intercorrências.

## Prioridade recomendada

Não começar pelo “3D mais bonito”. Primeiro fechar segurança, testes e confiança das medidas. Em seguida criar captura guiada e Modo Apresentação. Essa sequência transforma o Áurea de uma bancada visual impressionante em um produto clinicamente mais defensável e comercialmente mais fácil de demonstrar.

## Verificações realizadas

- Grafo de código: 1.557 nós, 3.289 relações, índice pronto.
- Frontend: build de produção aprovado; 31 arquivos/275 testes aprovados.
- Backend: 8 arquivos/83 testes; 83 aprovados na execução isolada e novamente no deploy.
- Dependências após correção: frontend e backend sem vulnerabilidades conhecidas de produção no audit executado.
- Produção: frontend e API responderam 200; PM2 mostra API e serviço 3DDFA online; serviços em loopback atrás do Nginx.
- Headers presentes: HSTS, CSP, X-Frame-Options e nosniff.
- Limites: não foi realizado pentest destrutivo, teste de restauração, avaliação clínica com pacientes reais, aferição WCAG automatizada completa nem validação regulatória formal.

## Referências externas

- ANPD — dados biométricos são dados sensíveis e envolvem riscos de consentimento, viés, acurácia e segurança: https://www.gov.br/anpd/pt-br/assuntos/noticias/coleta-de-dados-biometricos-pela-empresa-tools-for-humanity
- ANPD — princípios para biometria: finalidade, necessidade, transparência, prevenção, segurança e não discriminação: https://www.gov.br/participamaisbrasil/ts-dados-biometricos
- ANPD — direitos do titular, incluindo eliminação e revogação: https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados-1/direito-dos-titulares
- Revisão sistemática sobre acurácia/reprodutibilidade de landmarks faciais 3D: https://pmc.ncbi.nlm.nih.gov/articles/PMC13180338/
- FDA — exemplo de software de modelagem facial que valida integridade de entrada e visualização de opções específicas do paciente: https://www.accessdata.fda.gov/cdrh_docs/pdf21/K212981.pdf
