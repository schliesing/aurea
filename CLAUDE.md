# aurea

## 🐳 PRODUÇÃO É DOCKER (desde 2026-07-21)
Este app roda em CONTAINER (não PM2). Editar código NÃO muda o que está no ar — o container é um retrato congelado do build. Para aplicar mudanças em produção: `./redeploy-docker.sh` (build + troca + health, ~10s). NUNCA `pm2 start/restart` deste app (conflita com a porta do container). Rollback: `docker compose down && pm2 start <config antiga>`.
