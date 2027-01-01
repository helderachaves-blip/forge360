# Taxonomia de arquivos da 360IA

Única fonte das regras. Vale para o que for novo. O que já existe só muda de nome por lista "de → para" aprovada (ver "Renomear o que já existe"); pastas existentes não são reorganizadas.

## Regra geral e decisão do projeto

- Esta taxonomia é a regra geral, para todos os projetos.
- **Nomenclatura deliberada no projeto vence nele, só no que foi decidido;** no restante vale a regra geral. Deliberada = decidida com o usuário e registrada no projeto (`CLAUDE.md`, `MEMORY.md` ou registro de decisões). A skill segue a do projeto; se vir algo fora da taxonomia, aponta a diferença e pode propor, sem impor nem insistir no que já foi decidido.
- **Sem deliberação registrada, vale a regra geral.** Nome que apenas se repete nas pastas não é deliberação.
- A decisão do projeto trata de nomes e organização; não dispensa o "sim" para criar, mover ou renomear.

## Estrutura

- **Níveis fixos:** ENTIDADE → DEPARTAMENTO (`DEP-XXX`) → ASSUNTO. Abaixo disso, ordem e profundidade dependem da rotina e do tipo de arquivo. Só abrir nível quando for necessário.
  - Financeiro: banco, tipo de documento, ano, mês (`06 - JUNHO`), dia (`DIA_06`).
  - RH: pessoa e situação (`ATIVOS`/`INATIVOS`).
  - Cursos: origem, curso, módulo, aula.
- **Pasta:** contém só subpastas ou só arquivos, nunca os dois. Pasta hoje misturada não serve de referência.
- **Exceção:** projetos de código e arquivos cujo nome a ferramenta exige (`package.json`, `CLAUDE.md` etc.) seguem a própria estrutura.

## Qual setor é o dono do documento

Decide o **dono do conteúdo**, não quem usa ou executa. A primeira pergunta que resolver encerra:

1. Se a informação estiver errada, qual setor tem autoridade para corrigir?
2. Se o sistema fosse trocado amanhã, o documento ainda serviria? Sim = setor de negócio; não = TI.
3. Empate Marketing x Comercial: fala com o público em geral = Marketing; conduz um lead já em atendimento = Comercial.

Um original só, sem cópia no outro setor. Decide-se uma vez por tipo: o caso difícil vira linha em `precedentes.md`, consultada antes de perguntar ao usuário.

## Nomes (pastas e arquivos)

MAIÚSCULAS, o menor possível e intuitivo, sem acentos, artigos, preposições ou caracteres especiais. Só letras, números, espaço, `-` e `_`. Exceção: vírgula entre dígitos, só em nome de arquivo (`COMP_83326_CAL_75,38_100818`; ilustra só a vírgula, não a ordem abaixo).

**Ordem do nome do arquivo:** `DONO_CLASSE_SUBCLASSE_ASSUNTO`, do mais geral ao mais específico, com as classes no singular.

1. **Dono:** a que ou a quem o arquivo pertence na maior parte: produto ou cliente; sem eles, a empresa (`360IA`). Setor só quando o documento é do próprio setor. Não confundir com o setor dono do conteúdo, que define a pasta.
2. **Classe:** o tipo, por extenso, desta lista: `PRODUTO` (documento principal do produto), `MANUAL`, `KIT`, `JORNADA`, `RAIO-X`, `FICHA`, `GANTT`, `CONTRATO`, `PROPOSTA`, `OFERTA`, `CATALOGO`, `BRIEFING`. Classe nova só com o "sim" do usuário: a de um projeto fica registrada nele; a que serve a todos entra aqui.
3. **Subclasse:** a divisão da classe, se houver (`SCRIPT`, `POP`, `FLUXO`).
4. **Assunto:** o que é o documento.
5. **Data ou versão,** só se precisar, sempre no fim (`2026-12`, `V2`).

Exemplos: `A6EPO_KIT_SCRIPT_VENDAS`, `A5_PRODUTO_FINANCEIRO`, `360IA_CATALOGO_PRODUTO`. Parte que não existe fica de fora.

- O nome fica completo mesmo que repita o da pasta: o arquivo precisa ser entendido fora dela.
- Passou do limite: abreviar o assunto, nunca o dono.
- Não se aplica a código nem a nomes fixos (`CLAUDE.md`, `MEMORY.md`, `ROADMAP.md`, `README.md`, `PLANO_*.md`, `DECISOES*.md`, stories).
- Nome de pasta irmã fora desta ordem não serve de modelo, salvo se for o deliberado no projeto.

**Renomear o que já existe:** só documento próprio, nunca material de cliente ou de terceiros. Mostrar a lista "de → para", esperar o "sim" e atualizar na mesma ação tudo o que cita o nome antigo. Em repositório git, usar `git mv`.

## Limites

25 caracteres por pasta, 40 por arquivo (a extensão conta), 180 no caminho completo (o Excel falha acima de 218).

## O que o hook confere sozinho

O hook `file-guard` só cobra, no que for novo e dentro das raízes configuradas: minúsculas, acentos, caracteres fora do permitido, as preposições `DE`, `DA`, `DO`, `DOS` e os limites acima. O resto (setor, assunto, ordem do nome, pasta mista, "menor nome possível", artigos) é desta skill.

## Replicação

Padrão novo nasce com a lista de onde vale, nunca em algumas pastas só.

- **Ponto único antes de cópia:** se couber num lugar só, não replicar.
- **Lista oficial do projeto** vence a comparação de pastas irmãs.
- **Ativa** é a pasta com `CLAUDE.md`, `.claude/` ou sessão própria. **Inativa** só recebe o padrão com pedido expresso: item onde ninguém trabalha é sujeira.
- **Modelo, não cópia:** conteúdo próprio de uma pasta (nomes, estado, decisões) nunca vai para outra.
- **Replicar não altera o que já existe;** diferença é só apontada.
- **As próximas pastas também:** registrar o padrão no modelo ou no passo a passo que cria pastas novas.

## Limpeza de duplicatas

- **Cópia idêntica:** mesmo SHA-256. Só o hash prova; nome com "(2)" não prova nada.
- **Versão possivelmente superada:** conteúdo diferente. Nem a data nem o tamanho decidem qual é a boa: mostrar as diferenças e perguntar.
- **Protegidos (não entram na proposta):** documento fiscal, contrato e RH. Na dúvida sobre o tipo, é protegido.
- **Quarentena:** `F:\DADOS\_QUARENTENA\<PROJETO>\AAAA-MM-DD\`, mantendo abaixo o caminho relativo. `<PROJETO>` é o projeto ou cliente de origem. Só o usuário esvazia.
