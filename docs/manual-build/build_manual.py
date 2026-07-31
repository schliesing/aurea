import base64, re, markdown, pathlib
S = "/tmp/manual"
md = open("/root/aurea/docs/MANUAL-AUREA.md").read()

CAPTIONS = {
  "login":"Tela de login","minha-clinica":"“Minha clínica” — dados que marcam o laudo",
  "consentimento":"Consentimento do paciente","upload":"Envio da foto / paciente modelo",
  "analise-frontal":"Tela de análise (frontal)","analise-automatica":"Análise automática — relatório por região",
  "editor":"Editor (avaliação manual / simulação)","modo-foco":"Modo foco — rosto em tela cheia, ferramentas na lateral",
  "fichas":"Fichas de pacientes (histórico)","admin-seguranca":"Administração — aba Segurança / auditoria",
  "procedimentos":"Configurações — liga/desliga de procedimentos","laudo-pdf":"Exemplo de laudo em PDF gerado",
}
def img_html(name):
    p = f"{S}/{name}.png"
    if not pathlib.Path(p).exists(): return f'<p class="missing">[imagem {name} indisponível]</p>'
    b64 = base64.b64encode(open(p,"rb").read()).decode()
    cap = CAPTIONS.get(name, name)
    return f'<figure><img src="data:image/png;base64,{b64}"/><figcaption>{cap}</figcaption></figure>'

# marcadores podem vir com crases: `![SCREENSHOT: x]`  ou sem
placeholders = {}
def stash(m):
    name = m.group(1).strip()
    tok = f"@@IMG_{len(placeholders)}@@"
    placeholders[tok] = img_html(name)
    return "\n\n"+tok+"\n\n"
md = re.sub(r'`?!\[SCREENSHOT:\s*([a-z0-9-]+)\]`?', stash, md)

body = markdown.markdown(md, extensions=["extra","sane_lists","toc","nl2br"])
for tok,html in placeholders.items():
    body = body.replace(f"<p>{tok}</p>", html).replace(tok, html)

TEAL="#0e7c6b"
tpl = f"""<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
@page {{ size: A4; margin: 20mm 16mm 18mm; }}
* {{ box-sizing: border-box; }}
body {{ font-family: -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; color:#1c2b28; line-height:1.5; font-size:11.2pt; }}
.cover {{ page-break-after: always; height: 245mm; display:flex; flex-direction:column; justify-content:center; align-items:center; text-align:center; }}
.cover .ring {{ width:96px; height:96px; border:5px solid {TEAL}; border-radius:22px; position:relative; margin-bottom:26px; box-shadow:0 6px 30px rgba(14,124,107,.25); }}
.cover .ring::after {{ content:""; position:absolute; inset:24px; border:5px solid {TEAL}; border-radius:50%; }}
.cover h1 {{ font-size:44pt; margin:0; color:{TEAL}; letter-spacing:.5px; }}
.cover .sub {{ font-size:15pt; color:#5b6b67; margin-top:10px; }}
.cover .meta {{ margin-top:40px; font-size:11pt; color:#7a8a86; }}
h1,h2,h3 {{ color:{TEAL}; line-height:1.25; }}
h2 {{ page-break-before: always; border-bottom:2px solid #e3ece9; padding-bottom:6px; margin-top:0; font-size:20pt; }}
h3 {{ font-size:14pt; margin-top:1.4em; }}
h1:not(.x) {{ font-size:23pt; }}
blockquote {{ border-left:4px solid {TEAL}; background:#f3f8f6; margin:14px 0; padding:10px 16px; color:#33443f; border-radius:0 8px 8px 0; }}
code {{ background:#eef4f2; padding:1px 5px; border-radius:4px; font-size:.9em; }}
ul,ol {{ padding-left:22px; }}
li {{ margin:3px 0; }}
figure {{ margin:18px 0; text-align:center; page-break-inside:avoid; }}
figure img {{ max-width:100%; border:1px solid #d5e0dc; border-radius:8px; box-shadow:0 2px 10px rgba(0,0,0,.08); }}
figcaption {{ font-size:9.5pt; color:#7a8a86; margin-top:6px; font-style:italic; }}
table {{ border-collapse:collapse; width:100%; margin:12px 0; font-size:10.5pt; }}
th,td {{ border:1px solid #d5e0dc; padding:6px 9px; text-align:left; }}
th {{ background:#f3f8f6; color:{TEAL}; }}
hr {{ border:none; border-top:1px solid #e3ece9; margin:18px 0; }}
.missing {{ color:#b00; font-style:italic; }}
</style></head><body>
<div class="cover">
  <div class="ring"></div>
  <h1 class="x">Áurea</h1>
  <div class="sub">Análise e harmonização orofacial<br/>Manual do profissional</div>
  <div class="meta">MVP 1.0 · scanner.licitatech.online · 2026</div>
</div>
{body}
</body></html>"""
open(f"{S}/manual.html","w").write(tpl)
print("HTML gerado:", len(tpl), "bytes;", len(placeholders), "imagens embutidas")
