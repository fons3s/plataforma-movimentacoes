# Plataforma de movimentações

Aplicação web para movimentações de cargos e salários: um registro por caso, com documentos, histórico e uma fila de trabalho para cada área. Funciona no navegador, sem dependências, com dados de demonstração fictícios guardados localmente.

## Fluxo

```
Requisitante ─► Análise ─► Regional (se solicitada) ─► SESMT ─► PCO ─► ADP ─► Carta
   abre o caso   estudo        aprova ou devolve           ASO    alocação  folha
```

Cada área confirma a própria etapa. Devoluções voltam à análise com justificativa e ficam no histórico.

## Recursos

- Formulário guiado por tipo de movimentação, com protocolo por tipo e ano (`MOV`, `CNS`, `DES`, `REV`, `OUT`).
- Mesa de análise com memória de cálculo: diferenças salariais e de benefícios, retroativo, fórmulas e simulação sem gravar.
- Encaminhamento por caso ou lote, com validação de campos, competência e período e com cópia dos dados enviados.
- Filas por área (A trabalhar, Com pendência, Prazo vencido, Concluídas), com prazo da área separado do prazo do caso.
- Oito perfis de acesso com restrição por caso e por campo. PCO e SESMT não recebem valores salariais.
- Gestão de usuários e perfis personalizados, indicadores agregados e relatórios.
- Cartas após a aplicação em folha, com impressão ou PDF pelo navegador.

## Estrutura

| Caminho | Conteúdo |
| --- | --- |
| `app/index.html` | Ponto de entrada |
| `app/app.mjs`, `app/views.mjs` | Estado da interface, rotas e telas |
| `app/domain.mjs`, `app/workflow.mjs`, `app/work.mjs` | Regras do caso, etapas e filas das áreas |
| `app/calculation.mjs`, `app/processing.mjs` | Cálculo da movimentação e competência |
| `app/access.mjs`, `app/config.mjs` | Perfis, permissões e campos visíveis |
| `app/regional.mjs`, `app/analytics.mjs`, `app/export.mjs` | Aprovação regional, indicadores e exportação |
| `app/repository.mjs`, `app/seed.mjs` | Armazenamento local e dados de demonstração |
| `tests/` | 123 testes com o executor nativo do Node |

## Executar

```sh
npm start   # http://localhost:8000
npm test    # Node 22 ou mais recente
```

## Limites

Os dados ficam no navegador. Login, banco central, armazenamento de arquivos e integração com sistemas de folha estão fora desta versão.

## Licença

MIT. Veja `LICENSE`. A fonte Roboto, em `app/assets/`, mantém a licença original dela, do Google Fonts.
