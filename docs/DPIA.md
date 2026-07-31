# DPIA — Relatório de Impacto à Proteção de Dados (Scanner Clínico Facial)

> Documento vivo. Avaliação inicial (F5). Revisar antes de uso com pacientes reais.

## 1. Natureza do tratamento
Análise facial estética de apoio à avaliação clínica. Trata **dados pessoais sensíveis**:
imagem facial (biométrico) + sexo/etnia + medidas derivadas. Base legal pretendida:
**consentimento do titular** (art. 7º, I e art. 11, I da LGPD) — registrado e versionado.

## 2. Onde cada coisa roda (minimização)
- **Visão computacional (MediaPipe) roda 100% no navegador** — a imagem NÃO é enviada ao
  servidor para a análise. O único download externo é o modelo `.task` (CDN do Google).
- O backend só entra quando o profissional **opta por salvar** a sessão (histórico) ou
  exportar. Aí sim a foto é enviada e **cifrada em repouso**.

## 3. Ciclo de vida do dado
| Dado | Onde | Proteção | Retenção |
|---|---|---|---|
| Foto (ao salvar) | servidor `server/storage/*.enc` | **AES-256-GCM** (IV+tag no banco); chave fora do código | **30 dias** → purge automático (job 6/6h) marca `deletada` e apaga o arquivo |
| Landmarks/medidas/edições/sugestões | banco (SQLite) | acesso por token; auditado | mantidos (não são a imagem) |
| Consentimento | tabela `Consent` (versionado) | auditado | mantido |
| Trilha de auditoria | tabela `AuditLog` | **hash-chain** (cada elo inclui o hash do anterior; IDs hasheados) | longa (integridade) |

## 4. Direitos do titular
- **Revogação/Exclusão**: `DELETE /api/sessions/:id` apaga a sessão e os arquivos de foto
  (verificado). UI: botão "Excluir" no Histórico.
- **Acesso**: histórico por paciente.
- **Auditoria**: `GET /api/audit/verify` confirma a integridade da cadeia.

## 5. Riscos e mitigações
- **Imagem sensível** → processamento local + cifragem em repouso + retenção curta.
- **Adulteração de log** → hash-chain detecta.
- **Viés demográfico/“ideal” eurocêntrico** → faixas por sexo/etnia (não “ideal único”),
  etnia opcional e nunca inferida, sem beauty score, linguagem de hipótese.

## 6. ⚠️ PENDÊNCIAS antes de pacientes reais (não usar em produção real sem isto)
- **Autenticação real** (hoje é token compartilhado embutido no cliente = público). Implementar
  login por profissional + RBAC. O `profissionalId` no audit hoje é fixo.
- **Criptografia/anonimização do NOME** do paciente em repouso (hoje em claro no banco).
- **Controlador/Operador e DPO** definidos; região de armazenamento; contrato.
- **TLS já ok** (HTTPS). Backup cifrado do banco. Rotação da chave AES.
- **Contraindicações** por procedimento e **triagem de dismorfia (BDD)** (ver auditoria clínica).
- Revisar retenção de 30 dias com o controlador (pode ser 0 = só local).
