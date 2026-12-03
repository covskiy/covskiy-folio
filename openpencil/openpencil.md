# OpenPencil · подключение и работа из MiniMax Code

Инструкция для агента и человека: как подключиться к десктоп-редактору OpenPencil,
что уже настроено в этом репозитории и как рисовать в макетах программно.

## 0. Что это

**OpenPencil** — open-source дизайн-редактор (Figma-альтернатива, MIT). Читает и
пишет `.fig` нативно, умеет превращать HTML/CSS в слои. Работает локально: десктоп-
приложение на Windows (`%LOCALAPPDATA%\OpenPencil\OpenPencil.exe`) и веб-версия.

Главное для нас: приложение само поднимает **MCP-сервер** на `127.0.0.1:7600`, так
что агенту не нужен ни CLI OpenPencil, ни отдельный запуск — достаточно подключиться
к уже запущенному редактору.

| Слой               | Где лежит                          | Состояние                         |
| ------------------ | ---------------------------------- | --------------------------------- |
| Приложение         | `OpenPencil.exe`                   | запускается пользователем вручную |
| MCP-сервер         | `http://127.0.0.1:7600/mcp`        | поднимает приложение при старте   |
| Конфиг MCode       | `.mcp.json` в корне репозитория    | настроен                          |
| Skill агента       | `.agents/skills/open-pencil/`      | установлен через `skills` CLI     |
| Проверочный скрипт | `scripts/probe-openpencil-mcp.mjs` | в репозитории                     |

## 1. MCP-сервер

Конфигурация — **в репозитории**, файл `.mcp.json` в корне:

```json
{
  "mcpServers": {
    "open-pencil": {
      "type": "streamable-http",
      "url": "http://127.0.0.1:7600/mcp",
      "enabled": true,
      "description": "OpenPencil desktop editor MCP (running app)"
    }
  }
}
```

Рантайм читает `.mcp.json` из корня воркспейса и **мержит** его с пользовательским
`~/.minimax/mcp.json`: при одинаковом имени сервера выигрывает проектный. Поэтому
OpenPencil подключается сам в любом чате, открытом в этом репозитории, и не появляется
в остальных проектах. Файл можно коммитить — рантайм читает его только на чтение и
никогда не переписывает.

- Транспорт — `streamable-http` (обычный POST JSON-RPC по `/mcp`).
- Авторизация для localhost не требуется: токен генерируется автоматически, но
  запрос с `127.0.0.1` проходит без заголовка.
- CLI (`@open-pencil/cli`) не ставился и не нужен: те же операции доступны как
  MCP-инструменты.
- Из `oauth`-полей в проектном `.mcp.json` поддерживается только `oauth.callbackPort`;
  имена `matrix`, `nd`, `cu`, `__proto__`, `constructor`, `prototype` зарезервированы.

**Важно:** конфигурация MCP применяется к новым диалогам. В уже открытом чате
инструменты OpenPencil появятся только после перезапуска сессии в проекте.

## 2. Skill агента

Установлен официальный skill из репозитория `open-pencil/open-pencil`:

```
skills add open-pencil/open-pencil --agent universal --copy -y
```

- Файлы: `.agents/skills/open-pencil/` — `SKILL.md`, `references/design-authoring.md`,
  `LICENSE.txt`.
- Запись в `skills-lock.json`: `source: open-pencil/open-pencil`, `installMode: copy`,
  `computedHash` считает сам CLI — руками файлы в каталоге скила не править, иначе
  хеш разъедется и `skills update` будет переустанавливать скил.
- Обновление: `skills update open-pencil` (CLI ставится через `npx skills`; если
  npm-реестр недоступен — пакет `skills` можно взять из кеша npm офлайн).
- Скил объясняет агенту нюансы Figma Plugin API, `eval`, переменные, комментарии,
  статусы. Гайд по авторингу JSX — `references/design-authoring.md`, читать его
  **до** создания или правки дизайна.

## 3. Проверка связи

```bash
node scripts/probe-openpencil-mcp.mjs
```

Скрипт делает `initialize` → `tools/list` → `list_documents` → `list_pages` и печатает
открытые документы и страницы. Ожидаемый вывод: сервер `open-pencil`, версия
`0.16.0`, ~132 инструмента.

Если эндпоинт не отвечает — не запущен OpenPencil (порт живёт только пока открыто
приложение). Ручная проверка без MCode:

```bash
curl -X POST http://127.0.0.1:7600/mcp \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"probe","version":"1"}}}'
```

## 4. Типовой цикл работы

1. Агент вызывает `list_documents` — получает вкладки (`document_id`, например
   `tab-3`) и страницы.
2. `get_page_tree` / `query_nodes` / `find_nodes` — читает структуру.
3. `render` — рисует: на входе JSX-строка, на выходе id созданного узла.
4. `export_image` / `export_svg` / `export_pdf` — визуальная проверка.
5. `save_file` — фиксация в `.fig`, если правка нужна на диске.
6. `undo` / `redo` — откат, если результат не тот.

Быстрый пример, с которым проверялась связь (карточка 480×189):

```jsx
<Frame
  name="Demo Card"
  w={480}
  h="hug"
  flex="col"
  gap={12}
  p={32}
  bg="#FFFFFF"
  rounded={24}
  stroke="#E5E7EB"
  strokeWidth={1}
  shadow="0 8 24 #00000018"
>
  <Text name="Title" size={28} weight="bold" color="#111827">
    Привет, OpenPencil
  </Text>
  <Text name="Subtitle" size={16} color="#6B7280">
    Проверка связи MCP → редактор
  </Text>
  <Frame
    name="Button"
    w="hug"
    h={48}
    px={24}
    flex="row"
    items="center"
    justify="center"
    bg="#2563EB"
    rounded={12}
  >
    <Text size={16} weight="bold" color="#FFFFFF">
      Нарисовать
    </Text>
  </Frame>
</Frame>
```

Рендер-предупреждения возвращаются в ответе — читать их обязательно: молча
проигнорированный `w`/`h` даёт «съехавший» слой.

## 5. Инструменты (132, сгруппированы)

| Задача                  | Инструменты                                                                                                                                                                                                                                                                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Документы и страницы    | `list_documents`, `new_document`, `open_file`, `close_file`, `save_file`, `switch_page`, `activate_document`, `list_pages`, `get_current_page`, `create_page`                                                                                                                                                                                     |
| Чтение структуры        | `get_page_tree`, `get_node`, `node_tree`, `node_children`, `node_ancestors`, `node_bounds`, `page_bounds`, `find_nodes`, `query_nodes` (XPath), `get_selection`, `describe`                                                                                                                                                                       |
| Рисование               | `render` (JSX), `create_shape`, `create_vector`, `create_slice`, `import_svg`, `insert_icon`, `clone_node`, `group_nodes`, `ungroup_node`                                                                                                                                                                                                         |
| Правка                  | `update_node`, `batch_update`, `set_fill`, `set_stroke`, `set_radius`, `set_layout`, `set_layout_child`, `set_font`, `set_font_range`, `set_text`, `set_text_properties`, `set_effects`, `set_opacity`, `set_rotation`, `set_constraints`, `set_visible`, `set_locked`, `rename_node`, `delete_node`, `node_move`, `node_resize`, `reparent_node` |
| Компоненты и переменные | `create_component`, `create_instance`, `combine_as_variants`, `create_collection`, `create_variable`, `bind_variable`, `unbind_variable`, `import_design_tokens`, `design_to_tokens`                                                                                                                                                              |
| Сравнение и проверка    | `diff_nodes`/`diff_jsx`/`diff_create`/`diff_show`/`diff_apply`/`diff_visual`, `lint`, `lint_fix`, `analyze_colors`, `analyze_typography`, `analyze_spacing`, `analyze_overlaps`, `analyze_clusters`                                                                                                                                               |
| Экспорт                 | `export_image`, `export_svg`, `export_pdf`                                                                                                                                                                                                                                                                                                        |
| Рецензирование          | `add_comment`, `get_comments`, `reply_to_comment`, `resolve_comment`                                                                                                                                                                                                                                                                              |
| Прочее                  | `undo`, `redo`, `get_jsx`, `node_replace_with`, `get_codegen_prompt`, `get_font_status`, `list_fonts`, `viewport_set`, `viewport_zoom_to_fit`, `settings`                                                                                                                                                                                         |

## 6. Подводные камни

- **Корень доступа.** MCP-сервер пишет файлы только в свой корень (на этой машине —
  `C:\Users\Kup`). Экспорт с `path` в `C:\IT\constant` вернёт ошибку
  `Path is outside the allowed root`; картинки для проверки кладутся в `%TEMP%`.
- **Файлы `.fig` не трогаются без явной команды.** После рисования изменения живут
  в редакторе; на диск их записывает только `save_file`.
- **`save_file` в 0.16.0 не работает.** С `path` — `Path is outside the allowed root`
  (корнем считается `C:\Users\Kup`), без `path` — `Unknown command: save_file`.
  Рабочий путь — HTTP-команда приложения, минуя MCP-обёртку:
  `POST http://127.0.0.1:7600/rpc` с телом
  `{"command":"save_document","params":{"document_id":"tab-2"}}`.
  Ответ содержит `saved:true` и реальный путь файла; файл после этого меняется на
  диске.
- **Экспорт берёт один слой.** `export_svg`/`export_image` с несколькими `ids`
  отдают только один корень (файл с двумя id байт-в-байт равен выгрузке одного).
  Чтобы в выгрузку попал корпус устройства, он должен лежать **внутри**
  экспортируемого узла, а рядом — нет: `viewBox` берётся по границам самого фрейма,
  и вылезающее за них обрезается.
- **`undo`/`redo` откатывают только действия агента.** Если последнее действие сделал
  пользователь в редакторе, откат откажется — обходить это нельзя.
- **Шрифты.** Перед правкой `characters`, `fontSize`, `fontName` нужно
  `figma.loadFontAsync` для всех используемых шрифтов, иначе Figma-правило вернёт
  `Cannot write to node with unloaded font`. Новый шрифт тоже грузится заранее.
- **`render` с `replace_id`** обновляет узел на месте и сохраняет id потомков,
  совпавших по типу и имени; `keepChildren` сохраняет детей, но внутри такого слоя
  писать своих детей нельзя.
- **Текст в JSX** — только внутри `<Text>`; многострочный Markdown — шаблонной
  строкой: ``<Text markdown>{`...`}</Text>``.
- **Ошибки рендера** (placement сетки, неизвестный проп) возвращаются как warnings и
  игнорируются — проверять ответ каждый раз.

## 7. Файлы в `openpencil/`

| Файл                    | Что это                                                 |
| ----------------------- | ------------------------------------------------------- |
| `01-app-screens.fig`    | экраны приложения (открыт в редакторе, вкладка `tab-3`) |
| `02-sync-diagram.fig`   | презентационная схема синхронизации (слайд 4)           |
| `TZ-01-app-screens.md`  | ТЗ на экраны приложения                                 |
| `TZ-02-sync-diagram.md` | ТЗ на схему синхронизации                               |
| `assets/`               | растровые карты и иллюстрации                           |
| `openpencil.md`         | этот файл — инструкция по подключению                   |

Конфиг MCP-сервера лежит в корне репозитория: `.mcp.json` (в папке `openpencil/` его
нет — рантайм ищет только в корне воркспейса).

Дизайн-агентам: читай ТЗ (`TZ-*.md`) как ТЗ — там заданы холст, палитра и структура,
импровизировать не нужно.
