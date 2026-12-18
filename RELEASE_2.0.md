# Atlas 2.0 · Обновление действующего сайта

Ветка `atlas/release-2.0` продолжает `main` от `1e60558`. Включены настройки видимости и главной, задания с ответами и решениями мастера, оформление Retail, цели героя, стоянка, сумки, компания, письма и карта. Ремесло работает в прежнем виде. Лист D&D в выпуск не входит.

**Обновляем функцию atlas-play, затем страницу GitHub Pages.** Для действующего проекта с уже настроенной картографией SQL, повторный импорт кампании и установка пакетов не требуются. Если проект пустой, используйте [инструкцию первичной настройки](SUPABASE_ONLINE.md).

## 1. Сохраните кампанию

Попросите игроков на время обновления закрыть вкладки. Войдите мастером на действующий сайт. Откройте «Импорт и экспорт» → «Скачать JSON кампании». Проверьте, что файл скачался и содержит вашу компанию. Храните его отдельно от GitHub. Запишите текущую версию функции в [Supabase](https://supabase.com/dashboard/project/grllbjrsygszfqnllnsa/functions) и текущий коммит сайта.

## 2. Подготовьте ветку в Codespaces

Откройте [репозиторий](https://github.com/egorzubakin-sudo/wow-dnd) → Code → Codespaces. В терминале из корня проекта выполните

```bash
git status --short
git fetch origin
git log -1 --oneline origin/main
git ls-remote origin refs/heads/atlas/release-2.0
```

Если есть несохранённые изменения, используйте чистый Codespace. Если последняя команда вывела хеш ветки, выполните

```bash
git switch atlas/release-2.0
git pull --ff-only origin atlas/release-2.0
```

Если ветки на GitHub ещё нет, загрузите файл `atlas-2.0.bundle` из поставки в корень проекта через Explorer → Upload. Это файл с коммитами относительно `1e60558`. Выполните вместо двух предыдущих команд

```bash
git bundle verify atlas-2.0.bundle
git fetch ./atlas-2.0.bundle refs/heads/atlas/release-2.0
git switch -c atlas/release-2.0 FETCH_HEAD
git push -u origin atlas/release-2.0
```

Сам файл bundle не добавляйте в Git. Публикация ветки при настройке Pages на main сайт ещё не обновит.

## 3. Проверьте сборку

```bash
git log -1 --oneline
git merge-base --is-ancestor origin/main HEAD && echo "main входит в релиз"
python3 scripts/build.py
node scripts/templates.cjs
git diff --exit-code
node tests/core.cjs
node tests/online-game.mjs
```

Сверьте хеш с полученным релизом. Если подтверждения о main нет, сборка изменила файлы или тесты завершились ошибкой, остановитесь до развёртывания. Откройте [сравнение веток](https://github.com/egorzubakin-sudo/wow-dnd/compare/main...atlas/release-2.0), создайте Pull Request и дождитесь успешной проверки Check Atlas. Пока оставьте его открытым.

## 4. Обновите Supabase

Из той же ветки выполните команды по очереди

```bash
npx --yes supabase login
npx --yes supabase functions deploy atlas-play --project-ref grllbjrsygszfqnllnsa --no-verify-jwt --use-api
```

При входе откройте ссылку из терминала и подтвердите вход. Перед подтверждением развёртывания проверьте название проекта **Azeroth Atlas Shattered** и имя функции **atlas-play**. Флаг отключает проверку шлюза, сама функция проверяет токен в Supabase Auth и полномочия участника. Дождитесь сообщения Deployed Functions. При ошибке не объединяйте ветки.

## 5. Обновите сайт

Объедините проверенный Pull Request с main. В [Actions](https://github.com/egorzubakin-sudo/wow-dnd/actions) дождитесь успешного pages build and deployment. При уже работающей публикации из main / (root) настройки Pages менять не нужно.

Откройте [онлайн-кампанию](https://egorzubakin-sudo.github.io/wow-dnd/index.html?online=1), обновите страницу через Ctrl+Shift+R и проверьте надпись **Atlas 2.0** внизу. Проверьте имя компании, героев, казну, текущую стоянку, сумки и карту. В отдельном окне войдите игроком, убедитесь в правильном выборе героя и видимости разделов. Проверьте журнал заданий и адресатов писем. После этого можно возвращать игроков.

## Если что-то пошло не так

При пустом экране или ошибке сначала проверьте адрес сайта, вход и журнал функции. Не импортируйте резерв поверх рабочей кампании. Если функция обновилась, а Pages ещё нет, повторите публикацию клиента из того же коммита. После появления личных писем или ответов не откатывайте обработчик и не открывайте полный JSON в старой сборке из-за различий в проверках доступа. Приостановите игру и исправьте выпуск на основе 2.0.
