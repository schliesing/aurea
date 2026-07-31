# Manual do Áurea

### Análise e harmonização orofacial — guia do profissional

---

> **Como ler este manual:** ele acompanha a ordem em que você usa o sistema — do primeiro login até emitir o laudo. Cada tela tem um passo a passo numerado. Onde há um marcador de imagem, aparece uma foto da tela correspondente. Não é preciso ter conhecimento de informática: se você usa WhatsApp e câmera do celular, você usa o Áurea.

---

## 1. Apresentação

O **Áurea** é um sistema de **análise e harmonização orofacial** para uso do profissional (dentista, médico esteta e áreas afins). A partir de uma foto do rosto, ele:

- **mede** a proporção do rosto (terços, quintos, simetria e ângulos de perfil);
- **compara** cada medida com **faixas de referência** por sexo e etnia;
- **mostra os pontos reais de aplicação** de cada procedimento (onde se injeta, onde se ancora um fio etc.);
- **simula** o resultado de um ajuste na própria foto, com limites anatômicos;
- **gera um laudo em PDF** com a marca da sua clínica.

Pense no Áurea como uma **régua e um caderno de anotações inteligentes** para a conversa com o paciente: ele organiza o que os seus olhos já veem, coloca números do lado, e ajuda a explicar. O rosto do paciente é analisado **no seu próprio dispositivo** (a imagem não sai para servidores externos durante a análise).

### Aviso importante — leia antes de usar

O Áurea é uma ferramenta de **apoio educativo à avaliação clínica**. Repetindo o que o próprio sistema mostra em vários pontos:

> As medidas e hipóteses **não constituem diagnóstico, prescrição ou promessa de resultado.** As referências usam faixas por sexo/etnia e **variam entre indivíduos**. Toda conduta deve ser confirmada por profissional habilitado em avaliação presencial.

Três consequências práticas disso:

1. **Não existe "nota de beleza" nem "escore do rosto".** O sistema nunca diz que um rosto é bonito ou feio. Ele só informa, medida por medida, se está *dentro*, em *atenção* ou *fora* de uma faixa de referência.
2. **A faixa de referência não é um "ideal único".** É um intervalo observado em populações. Estar "fora da faixa" é um convite a *avaliar*, não um "defeito a corrigir".
3. **Recomenda-se triagem de Transtorno Dismórfico Corporal (TDC)** antes de indicar qualquer procedimento estético. O sistema foi desenhado para enfatizar a variação normal do rosto humano.

---

## 2. Primeiro acesso

### 2.1. Entrar no sistema (login)

O acesso é **restrito a profissionais**. Não há autocadastro: quem cria a sua conta é o **administrador** da clínica (veja a seção 8). Você recebe do administrador um **e-mail (ou nome) de acesso** e uma **senha provisória**.

`![SCREENSHOT: login]`

Passo a passo:

1. Digite seu **e-mail ou nome** no primeiro campo.
2. Digite sua **senha** no segundo campo.
3. Clique em **Entrar**.

Se algo estiver errado (e-mail ou senha incorretos), aparece uma mensagem em vermelho logo acima do botão. É só corrigir e tentar de novo.

### 2.2. Trocar a senha provisória

Na **primeira vez** que você entra (ou sempre que o administrador redefinir sua senha), o sistema **obriga a criar uma senha pessoal** antes de deixar você seguir. Essa tela não pode ser pulada.

Passo a passo:

1. Em **Senha provisória (atual)**, digite a senha que o administrador te passou.
2. Em **Nova senha**, crie sua senha pessoal (mínimo de **8 caracteres**).
3. Repita em **Confirme a nova senha**.
4. Clique em **Salvar e continuar**.

A partir daí, use sempre a sua senha nova. O sistema **não guarda** sua senha em texto — só um "crachá" temporário de sessão.

### 2.3. Preencher "Minha clínica"

Logo após o primeiro login, o Áurea abre automaticamente a tela **Minha clínica**. São os dados que **aparecem no cabeçalho e no rodapé dos seus laudos**. Você pode preencher agora ou clicar em **Preencher depois** (é dispensável nesse primeiro momento), mas vale a pena fazer logo — o laudo fica com a sua identidade.

`![SCREENSHOT: minha-clinica]`

Campos disponíveis:

- **Nome da clínica** (nome fantasia)
- **CNPJ**
- **Responsável técnico** (nome do profissional responsável)
- **Registro do conselho (CRO/CRM)** — ex.: `CRO-SP 12345`
- **Telefone**
- **E-mail de contato**
- **Endereço**
- **Logotipo** — clique em **Enviar logo** e escolha uma imagem (PNG, JPG ou WebP). O sistema reduz a imagem automaticamente para deixá-la leve. Você pode **Trocar logo** ou **Remover** depois.

Ao terminar, clique em **Salvar**. Aparece a confirmação "*Perfil salvo — já aparece nos seus próximos laudos*". Você pode reabrir essa tela quando quiser pelo botão **Minha clínica** no menu lateral (veja a seção 7).

---

## 3. Fluxo de uma avaliação, passo a passo

Cada avaliação segue três etapas rápidas: **consentimento → foto → análise**.

### 3.1. Consentimento do paciente

Antes de qualquer foto, aparece a tela de **Consentimento e uso de imagem**. Ela é **obrigatória** (não dá para pular) porque a foto do rosto é um **dado biométrico sensível** (exigência da LGPD).

`![SCREENSHOT: consentimento]`

Leia com o paciente e marque as **duas caixas**:

1. **Autorização do tratamento da imagem facial** — o paciente autoriza a análise estética, ciente de que o processamento ocorre no dispositivo e de que ele pode revogar e pedir a exclusão a qualquer momento.
2. **Entendimento de que não é diagnóstico** — o paciente entende que os resultados são apoio educativo, e **não** diagnóstico, prescrição ou promessa de resultado.

A tela também traz uma lembrança clínica: **recomenda-se triagem de TDC** antes de indicar procedimentos. Só depois de marcar as duas caixas o botão **Concordar e iniciar** libera.

### 3.2. Enviar a foto (frontal e perfil)

`![SCREENSHOT: upload]`

Você tem **duas formas** de começar:

**Opção A — paciente real:**

1. Preencha a **identificação** do paciente:
   - **Nome / identificação** (pode ser "Paciente 001" se preferir não usar o nome).
   - **Sexo biológico** — calibra a escala de medida e as faixas de referência.
   - **Data de nascimento** (opcional) — se preenchida, habilita o **aviso clínico de idade** (veja a seção 10).
   - **Etnia** (opcional) — só ajusta as faixas de referência; não muda mais nada.
2. Envie a **Foto frontal**: clique na área "Foto frontal" (ou arraste a imagem para dentro dela). O sistema detecta o rosto e mostra **"Rosto detectado ✓"**.
3. Envie a **Foto de perfil** (opcional, mas recomendada para os ângulos de perfil).
4. Clique em **Abrir análise →**.

> **Dica:** enquanto você preenche a ficha, o sistema já vai "aquecendo" o detector de rosto em segundo plano, para a foto ficar pronta mais rápido.

**Opção B — paciente modelo (demonstração):** clique em **⚡ Usar paciente modelo (demo)**. O sistema carrega um rosto de exemplo (frontal + perfil) já pronto para você conhecer todas as telas sem precisar de foto real. Ótimo para treinar ou demonstrar.

> **Sobre a foto de perfil:** o detector automático funciona muito bem na foto frontal. No **perfil de verdade** (rosto de lado), ele às vezes não encontra o rosto sozinho — nesse caso você marca os pontos manualmente na foto (veja a seção 4.2). É normal e esperado.

### 3.3. A tela de análise

Depois de **Abrir análise →**, você entra na **estação de trabalho**. É aqui que você passa a maior parte do tempo. A próxima seção explica cada parte dela.

---

## 4. Tela de Análise

A tela de análise tem **três colunas**: o **menu de ferramentas** (esquerda), o **visualizador do rosto** (centro) e o **painel de Regiões** (direita).

`![SCREENSHOT: analise-frontal]`

> Cada painel lateral pode ser **recolhido** clicando na setinha (`‹` na esquerda, `›` na direita), o que dá mais espaço para o rosto. Para trazer de volta, clique na tira fina que fica na borda.

### 4.1. O menu de ferramentas (coluna esquerda)

De cima para baixo:

- **Fluxo do exame** — cinco marcadores (Fotos → Mapa geométrico → Análise detalhada → Planejamento → Relatório) que indicam em que etapa você está. É só um guia visual.

- **Ferramentas / Overlays** — botões que ligam e desligam camadas sobre a foto (clicou uma vez, liga; clicou de novo, desliga):
  - **Editor ✦** — abre o editor de simulação (seção 6). Quando está no editor, esse botão vira **◀ Análise** para voltar.
  - **Malha** — desenha a malha de pontos do rosto (a "teia" que marca as feições).
  - **Micro-malha** — uma versão bem mais detalhada da malha (centenas de pequenos triângulos).
  - **Terços** — desenha as linhas que dividem o rosto em terço superior, médio e inferior.
  - **Quintos** — desenha as linhas verticais que dividem a largura do rosto em cinco partes ("cinco olhos").
  - **Faixas ref.** — mostra as faixas de referência de terços/quintos como uma **faixa sombreada** (um intervalo aceitável), e não como uma linha-alvo única.
  - **Rótulos** — mostra os nomes dos pontos anatômicos sobre a foto: à direita **Tricótion, Glabela, Násio, Subnasal, Mentoniano**; à esquerda **Terço superior/médio/inferior**; e os marcadores **1/5** na base (quando Quintos está ligado).

- **Opacidade da malha** — um controle deslizante para deixar a malha mais forte ou mais apagada, conforme sua preferência.

- **⚙ Procedimentos** — abre as configurações de quais procedimentos aparecem (seção 9).
- **Apresentação** — modo em que os painéis somem e só o rosto ocupa a tela, para o paciente acompanhar. Saia com **ESC** ou pelo botão "✕ Sair da apresentação".
- **🌙 Escuro / ☀️ Claro** — alterna o tema visual (fundo claro ou escuro).

Mais abaixo ainda ficam os botões de **Sessão** (Salvar, Laudo, Fichas — seção 7), o **status da sessão** (qualidade e confiabilidade da foto), os dados do **paciente** e do **profissional logado** (com o botão **Sair**).

### 4.2. O visualizador (centro)

No topo do centro há três botões: **Frontal**, **Perfil** e **Análise automática**.

- **Frontal** — mostra a foto de frente com a malha e os rótulos. É a vista principal.
- **Perfil** — mostra a foto de lado. Aqui aparece o botão **Marcar pontos**: ao ligá-lo, você arrasta cada ponto cefalométrico para o lugar anatômico certo sobre a foto (Násio, ponta do nariz, subnasal, lábios, pogônio etc.). Há também o botão **✨ Detectar perfil (auto)**, que tenta pré-marcar os pontos automaticamente — depois você só ajusta o que precisar. Conforme você move os pontos, **os ângulos de perfil atualizam ao vivo** no painel direito.
- **Análise automática** — abre o relatório completo região por região (seção 5). Fica disponível assim que a foto frontal está pronta.

**Controles de zoom** (canto do visualizador):

- **＋** aproxima · **－** afasta · **⟳** ajusta o rosto à tela (volta ao tamanho padrão).
- **⤢ (tela cheia / foco)** — expande o rosto para ocupar a tela inteira. Saia com **ESC** ou clicando de novo.
- O número ao lado (ex.: **100%**) mostra o zoom atual. Você também pode dar zoom com a rolagem do mouse e **arrastar** a foto para deslocá-la.

### 4.3. O painel de Regiões (coluna direita)

Este painel mostra as **medidas** do rosto. Cada bloco tem um selo colorido de status:

- 🟢 **Dentro do ideal** · 🟡 **Atenção** · 🔴 **Fora do ideal**

Os blocos:

- **Escala de calibração** — como o sistema converte pixels em milímetros. Ele usa a **distância entre os cantos internos dos olhos** (intercantal interna) como régua conhecida. Mostra a referência em mm e o "mm por pixel". É o que permite ao sistema falar em milímetros de verdade.

- **Terços faciais** — o rosto se divide em três faixas de altura (testa, meio e parte inferior). O painel mostra a proporção **superior/médio** e **médio/inferior**. Perto de "1,00" significa terços equilibrados; a porcentagem (ex.: `+8%`) indica o quanto um terço é maior que o outro.

- **Quintos faciais** — a **largura** do rosto idealmente equivale a "cinco olhos" lado a lado. Mostra **largura facial / 5 olhos** e **base do nariz / distância intercantal**. Diz se o rosto está mais largo ou mais estreito que a faixa de referência.

- **Simetria** — mostra a **assimetria média** (em %) entre os dois lados do rosto e o **desvio do mento** (em mm) em relação ao eixo do meio. Assimetria pequena é normal em qualquer rosto.

- **Perfil — ângulos cefalométricos** (aparece quando há foto de perfil com pontos marcados) — ângulos como nasofrontal, nasofacial, mentolabial etc., cada um com a **faixa de referência** entre parênteses e um pontinho de status. Traz avisos honestos, por exemplo que o ângulo cervicomental é muito sensível à postura da foto, e a leitura da **Linha E** (posição dos lábios).

- **Hipóteses para avaliação** — uma lista de procedimentos **priorizados pelos desvios das medidas**. Cada item tem uma barrinha de prioridade (alta/média/baixa). **Não é probabilidade nem diagnóstico** — é uma sugestão de *o que olhar primeiro*, a confirmar na consulta. Quando houver, aparecem também as **contraindicações** em destaque.

> **Como explicar ao paciente:** os números e cores organizam a conversa ("aqui a proporção está dentro da faixa, aqui vale a pena avaliar"). Nunca apresente como "o que está errado no seu rosto".

---

## 5. Análise automática

Clique em **Análise automática** (ao lado de Frontal/Perfil). Abre um relatório que percorre o rosto **região por região**, comparando cada medida com as faixas de referência.

`![SCREENSHOT: analise-automatica]`

As regiões avaliadas são:

1. **Testa**
2. **Periorbital** (olhos / olheira)
3. **Nariz**
4. **Malar** (maçãs do rosto)
5. **Mandíbula**
6. **Mento** (queixo)
7. **Simetria** (global)

Para cada medida de cada região, o relatório traz três informações:

- **Como está** — o valor medido no paciente.
- **Faixa de referência** — o intervalo esperado (por sexo/etnia).
- **Leitura** — uma frase em linguagem simples explicando o achado (ex.: "*Base do nariz mais estreita que a faixa de referência*").

Cada região também lista suas **Hipóteses para avaliação** (procedimentos possíveis para aquela área, com prioridade e contraindicações).

No fim do relatório há dois resumos:

- **Plano sugerido (resumo)** — a lista de procedimentos priorizados pelos desvios, sem repetições. É **prioridade de avaliação, não prescrição** — confirmar em consulta.
- **Resumo das faixas (contagem)** — quantas medidas ficaram *dentro*, em *atenção* e *fora* da faixa. **Isso é uma contagem factual, não uma nota.**

> **Reforço importante:** a análise automática **não dá escore de beleza nem harmonia**. Tudo é por medida e por região, sempre comparado a uma **faixa por população** — nunca a um "rosto ideal único". Feche o relatório no botão **Fechar** ou clicando fora dele.

---

## 6. Editor (avaliação manual / simulação)

O **Editor** é onde você **simula** um ajuste na foto e vê os **pontos reais de aplicação** de cada procedimento. Abra pelo botão **Editor ✦** no menu esquerdo. (O editor demora um instante a mais para abrir na primeira vez, porque carrega o motor 3D.)

`![SCREENSHOT: editor]`

### 6.1. As ferramentas (barra superior/lateral do editor)

Selecione uma ferramenta e depois atue sobre o rosto:

- **Mover ponto** — arraste um ponto para deslocar aquela região do rosto (o principal modo de simular volume/posição). Ao selecionar um ponto, você pode ainda **ajustá-lo com as setas do teclado** (← ↑ → ↓); segurando **Shift**, o passo é ultrafino.
- **+ Ponto** — adiciona um **ponto livre** em qualquer lugar do rosto (clique para criar). Serve para simular um ajuste onde não há um ponto pronto. **Clique com o botão direito** sobre ele para removê-lo.
- **Inflar** — clique numa área para **dar volume** (efeito de "encher").
- **Reduzir** — o oposto: clique para **tirar volume** naquela área.
- **Girar** — aplica uma leve **rotação/torção** local no tecido.
- **Suavizar** — passe o "pincel" sobre a pele para **suavizar** a textura (rugas/sulcos). Essa ferramenta protege automaticamente olhos, lábios e sobrancelhas.

**Pincel** e **Intens.** (dois controles deslizantes):

- **Pincel** regula o **tamanho** da área afetada.
- **Intens.** regula a **força** do efeito (inflar/reduzir/girar/suavizar).

**Desfazer / Refazer / Limpar** (botões `↶` `↷` `Limpar`):

- **↶ Desfazer** — desfaz a última ação.
- **↷ Refazer** — refaz o que você acabou de desfazer.
- **Limpar** — apaga **todas** as simulações e volta ao rosto original.

### 6.2. Os interruptores (toggles) do editor

Cada um liga/desliga um comportamento (passe o mouse por cima para ver a dica):

- **⇋ Espelho** — trava de simetria: ao ajustar um lado do rosto, o sistema **reproduz automaticamente o mesmo ajuste no lado oposto**. Ótimo para manter os dois lados iguais.
- **⊞ Travar região** — impede que a simulação "**vaze**" para as feições vizinhas (ex.: mexer no queixo sem puxar o lábio junto). Vem ligado por padrão.
- **◐ Profundidade 3D** — dá **relevo 3D** ao rosto na simulação (ressaltos e sulcos), usando a profundidade detectada na foto. É uma camada visual, para o resultado parecer mais real.
- **▦ Estresse** — pinta em cima da foto **onde a simulação está muito esticada**. É um alerta de *plausibilidade geométrica* (se o ajuste ficou exagerado demais), **não** uma avaliação da qualidade do rosto.
- **◑ Curvatura** — mostra a curvatura da superfície: **âmbar = ressalto** (convexo), **azul = sulco** (côncavo). Ajuda a enxergar o relevo do rosto.

> **Anti-exagero automático:** se você puxar um ponto longe demais, o sistema **atenua** a simulação sozinho para o rosto não "dobrar" ou distorcer. Quando isso acontece, aparece o aviso **"simulação atenuada"**.

### 6.3. Chips de procedimento (os pontos reais de aplicação)

Abaixo das ferramentas ficam os **chips de procedimento** — um botão para cada procedimento habilitado. Ao ligar um chip, aparecem sobre a foto os **pontos reais de aplicação** daquele procedimento (onde de fato se injeta, se ancora o fio etc.), fiéis à literatura clínica.

Alguns exemplos de chips (dependem do que estiver habilitado em Procedimentos):

- AH sulco nasolabial, AH mandíbula (jawline), AH mento (lateral/central), AH malar (maçãs), AH lábios, AH têmporas
- Toxina — testa, glabela, pés de galinha, masseter
- Bioestimulador de colágeno, Fios de sustentação (PDO)
- **AH olheira (tear trough)** e **AH rinomodelação (dorso nasal)** — em **vermelho**, por serem **zonas de alto risco vascular**

Observações úteis:

- Quando um procedimento tem **variantes** (ex.: mento *lateral* vs. *central*), ligar uma **desliga a outra** — só uma variante fica ativa por vez.
- Chips em **vermelho** sinalizam **alto risco vascular**; em tons intermediários, risco médio. Cautela redobrada nessas zonas.
- Se nenhum ponto aparecer, o editor avisa: "*Ligue um procedimento acima para mostrar os pontos de ajuste*".

### 6.4. O painel de leitura (material e dose)

Ao arrastar um ponto, aparece na lateral direita da foto um **painel de leitura** com:

- **Região e deslocamento em mm** do ajuste.
- **Procedimento sugerido + material** (ex.: tipo de preenchedor e volume) e um selo de **fidelidade** (o quanto a sugestão é bem embasada) ou a marca **"hipótese"**.
- **Contraindicações**, quando houver.
- Um comparador **Antes ↔ Depois** (arraste para revelar o rosto original x o simulado).
- **Dose somada do plano** — soma o material de todos os ajustes (ex.: "AH 2,5 ml", "Toxina 30 U"). Se ultrapassar o **teto de segurança**, aparece o aviso **"⚠ acima do teto de segurança"**. Quando o paciente já recebeu toxina nos últimos 90 dias (de sessões salvas), o sistema soma e mostra em relação ao limite da janela de 90 dias.

### 6.5. Zoom e Modo foco (⤢ tela cheia)

O editor tem seus próprios controles de zoom (**−**, **+**, **⟳** ajustar, e o percentual). Você também dá zoom com a rolagem do mouse e arrasta a foto para deslocá-la.

O botão **⤢ (Modo foco)** coloca o editor em **tela cheia**: as ferramentas vão para uma **coluna lateral** e o **rosto ocupa a tela toda**, dando o máximo de área para trabalhar com precisão. É ideal na hora de detalhar. Para **sair**, pressione **ESC** ou clique no botão **"✕ Sair do foco"**.

`![SCREENSHOT: modo-foco]`

---

## 7. Salvar, Fichas e Laudo

Os botões de **Sessão** ficam no menu lateral esquerdo.

### 7.1. Salvar a sessão

Clique em **💾 Salvar**. O sistema guarda a sessão (fotos, medidas, pontos e simulações) **de forma criptografada** (cifrada em repouso). O botão mostra "Salvando… → ✓ Salva". Salvar é **opcional** — o app funciona mesmo sem salvar —, mas é o que permite reabrir o caso depois e acompanhar o paciente entre consultas.

### 7.2. Fichas (histórico de pacientes)

Clique em **🗂 Fichas** para abrir o histórico.

`![SCREENSHOT: fichas]`

- À **esquerda**, a lista de pacientes, com uma **caixa de busca** por nome.
- Clique num paciente para ver, à **direita**, todas as **sessões** dele (com data e um resumo das medidas).
- Em cada sessão: **Reabrir** (recarrega foto, pontos e medidas daquele dia) ou **Excluir** (apaga aquela sessão).
- **Excluir ficha** (apenas administrador) — apaga a **ficha inteira** do paciente, com **todas** as sessões e fotos. Pede **confirmação dupla** e é **irreversível**. Existe para atender pedidos de exclusão de dados (**LGPD** — direito do titular).

### 7.3. Gerar o Laudo em PDF

Clique em **📄 Laudo PDF**. O sistema gera um **documento em PDF** com as medidas, as hipóteses, o plano (quando houver simulações) e uma imagem do rosto analisado — tudo com o **cabeçalho e rodapé da sua clínica** (os dados de "Minha clínica" da seção 2.3). É o documento que você entrega/arquiva.

`![SCREENSHOT: laudo-pdf]`

---

## 8. Administração (apenas administrador)

Se você é **administrador**, aparece o botão **⚙️ Administração** no menu. Ele tem duas abas.

### 8.1. Aba "👥 Profissionais"

Aqui você gerencia quem usa o sistema:

- **Criar novo profissional** — preencha **nome**, **e-mail**, escolha o **papel** e defina uma **senha provisória** (mínimo de 8 caracteres). O profissional troca essa senha no primeiro acesso. Clique em **Criar**.
- **Papéis de acesso** (o que cada um pode fazer):
  - **Administrador** — acesso total, incluindo esta tela e a aba de Segurança.
  - **Profissional** — usa o sistema normalmente (análise, editor, laudos).
  - **Visualização** — perfil de acesso restrito à consulta.
- Para cada profissional da lista você pode: mudar o **papel**, **Resetar senha** (define uma nova provisória), **Encerrar sessões** (desconecta aquela pessoa de todos os aparelhos) e **Desativar / Reativar** a conta.
- **Proteções:** você **não pode** mudar o seu próprio papel nem desativar a si mesmo, e o sistema impede que o **último administrador ativo** se tranque para fora.

### 8.2. Aba "🔐 Segurança"

`![SCREENSHOT: admin-seguranca]`

- **Rotação de sessões** — o botão **🔄 Encerrar TODAS as sessões** desconecta **todo mundo** (inclusive você) de uma vez. Use ao desligar um colaborador, ao suspeitar de vazamento de acesso, ou após trocar o segredo do servidor.
- **Alerta de credenciais** — se o servidor está em produção e nenhuma credencial foi trocada desde a instalação, aparece um aviso pedindo para trocar a senha / rotacionar o segredo.
- **Trilha de auditoria** — um **registro pesquisável** de tudo o que aconteceu no sistema (logins, acessos a dados, exclusões, exportações, mudanças de senha/papel etc.). Você pode **filtrar** por tipo de ação, resultado (sucesso/falha), período (de/até) e ID do paciente, e **navegar por páginas**. O sistema também confirma que a cadeia de registros está **íntegra** (não foi adulterada).

---

## 9. Configurações (⚙ Procedimentos)

Clique em **⚙ Procedimentos** (no menu de ferramentas) para escolher **quais procedimentos aparecem** nas sugestões, nas hipóteses e como chips no editor.

`![SCREENSHOT: procedimentos]`

- Ligue **apenas os procedimentos que você realiza ou indica** — só os habilitados entram no sistema.
- Os procedimentos vêm agrupados em três categorias: **Injetáveis** (ácido hialurônico / toxina), **Não cirúrgicos avançados** (bioestimulador, fios) e **Cirúrgicos** (hipótese / encaminhamento).
- Cada item mostra o **agente**, a **faixa de material** típica e o **nível de evidência** (de A, mais forte, a D, consenso). Você pode **Ligar todos** / **Desligar todos** de uma categoria.
- No fim há um bloco de **Contraindicações e segurança** por tipo de agente, e o lembrete de **triagem de TDC**. A lista de contraindicações **não é exaustiva** — a avaliação presencial é soberana.

> Sua escolha fica **salva no seu navegador**, então da próxima vez o Áurea já abre do seu jeito.

---

## 10. Boas práticas e limites

### Para uma boa análise

- **Enquadramento:** rosto de frente, olhando para a câmera, cabelo afastado da testa, sem sorrir de forma forçada. O sistema indica **"Rosto detectado ✓"** e a **Confiabilidade** ("alta" / "checar pose") no status da sessão.
- **Iluminação:** luz uniforme, sem sombras fortes de um lado só.
- **Perfil:** para os ângulos de perfil, padronize a foto de lado com a cabeça em posição neutra (horizontal de Frankfort). Alguns ângulos (como o cervicomental) mudam muito conforme a inclinação do pescoço — o sistema avisa quando isso vale.

### O que o Áurea NÃO faz (limites)

- **Não diagnostica** e **não prescreve.** Tudo é apoio educativo à sua avaliação.
- **Não dá nota de beleza** nem "escore de harmonia". Só compara medidas a faixas.
- **As faixas de referência variam por indivíduo.** "Fora da faixa" é um convite a avaliar, não um defeito.
- **Não substitui a avaliação presencial**, que é sempre soberana.

### Sinais de segurança

- **Zonas de alto risco vascular** aparecem sinalizadas em **vermelho** nos chips de procedimento (ex.: olheira / tear trough e rinomodelação). Esses procedimentos vêm **desligados por padrão** e exigem experiência, técnica e conhecimento anatômico.
- **Teto de dose:** a "dose somada do plano" avisa em vermelho quando o total ultrapassa o limite de segurança (por sessão, para ácido hialurônico; por janela de 90 dias, para toxina).
- **Trava de idade (aviso):** se a data de nascimento indicar **menor de 18 anos**, aparece um **aviso clínico** ("⚠️ Menor de 18 anos") lembrando que procedimentos estéticos eletivos exigem cautela redobrada e, em geral, consentimento/representação legal. **O sistema não bloqueia** — apenas sinaliza; a conduta é sua.
- **Triagem de TDC (Transtorno Dismórfico Corporal):** recomendada antes de indicar qualquer procedimento estético.

---

## Relação de imagens a capturar (SCREENSHOT)

Marcadores usados neste documento, na ordem em que aparecem:

1. `SCREENSHOT: login` — tela de entrada do profissional.
2. `SCREENSHOT: minha-clinica` — modal "Minha clínica" (dados/logo da clínica).
3. `SCREENSHOT: consentimento` — modal de consentimento e uso de imagem (duas caixas).
4. `SCREENSHOT: upload` — tela "Nova análise facial" (ficha do paciente + envio das fotos + paciente modelo).
5. `SCREENSHOT: analise-frontal` — estação de análise com a vista frontal (menu, malha/rótulos, painel de Regiões).
6. `SCREENSHOT: analise-automatica` — modal de Análise automática (relatório região por região + resumos).
7. `SCREENSHOT: editor` — editor de simulação (ferramentas, toggles, chips de procedimento, painel de leitura/dose).
8. `SCREENSHOT: modo-foco` — editor em tela cheia (Modo foco), rosto ocupando a tela e ferramentas na lateral.
9. `SCREENSHOT: fichas` — modal "Fichas de pacientes" (lista + sessões, reabrir/excluir).
10. `SCREENSHOT: admin-seguranca` — Administração, aba Segurança (rotação de sessões + trilha de auditoria).
11. `SCREENSHOT: procedimentos` — modal "Procedimentos disponíveis" (liga/desliga por procedimento).
12. `SCREENSHOT: laudo-pdf` — exemplo do laudo em PDF gerado (com a marca da clínica).

> Sugestão: capturar as telas com o **paciente modelo (demo)** para não expor dados reais.
