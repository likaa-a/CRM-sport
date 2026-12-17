---
name: "Секция"
description: "Светлая CRM спортивной школы. Стеклянные поверхности, Cherry и Matcha."
colors:
  primary: "#670626"
  primary-dark: "#430419"
  secondary: "#922044"
  accent: "#922044"
  light: "#F8EDF1"
  background: "#FAFAFA"
  surface: "#FFFFFF"
  text: "#211C1E"
  muted: "#686168"
  border: "#EAE7E9"
  matcha: "#BAD797"
  success: "#527333"
  warning: "#885022"
  error: "#A02636"
  info: "#365D7B"
  success-ink: "#527333"
  success-tint: "#EFF5E7"
  warning-ink: "#670626"
  warning-tint: "#F8EDF1"
  danger-ink: "#a13333"
  danger-tint: "#fcecec"
typography:
  headline:
    fontFamily: "Manrope, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "-0.7px"
  title:
    fontFamily: "Manrope, sans-serif"
    fontSize: "18px"
    fontWeight: 700
    letterSpacing: "-0.3px"
  body:
    fontFamily: "Manrope, sans-serif"
    fontSize: "14px"
  label:
    fontFamily: "Manrope, sans-serif"
    fontSize: "13px"
    fontWeight: 600
  supporting:
    fontFamily: "Manrope, sans-serif"
    fontSize: "12px"
  metric:
    fontFamily: "Manrope, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1.35
    letterSpacing: "-0.8px"
rounded:
  badge: "999px"
  tile: "8px"
  navigation: "16px"
  control: "16px"
  metric: "20px"
  surface: "20px"
  dialog: "28px"
spacing:
  compact: "8px"
  small: "12px"
  regular: "16px"
  panel-gap: "22px"
  panel-inset: "24px"
  page-inset: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "10px 17px"
  button-primary-hover:
    backgroundColor: "{colors.primary-dark}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.primary}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "10px 17px"
  button-ghost:
    textColor: "{colors.text}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "10px 17px"
  field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "10px 12px"
    height: "44px"
  navigation-active:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.navigation}"
    padding: "10px 13px"
  badge:
    backgroundColor: "{colors.light}"
    textColor: "{colors.primary}"
    rounded: "{rounded.badge}"
    padding: "5px 9px"
  panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.surface}"
  metric:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.metric}"
    padding: "17px 18px"
  sidebar:
    backgroundColor: "{colors.surface}"
    width: "236px"
  header:
    backgroundColor: "{colors.surface}"
    height: "82px"
---



# Дизайн-система «Секции»

Цвета, интервалы, радиусы, тени и длительности переходов задаются в `frontend/src/styles/tokens.css`. Общие стили компонентов находятся в `glass.css`, композиция страниц — в `scenes.css`. Интерфейс использует локальный Manrope, табличные цифры и иконки Lucide.

## Поверхности

Белая рабочая область отделена от фона световой границей и мягкой тенью. Размытие сосредоточено на навигации, диалогах и внешних панелях. Для плотных таблиц использован более непрозрачный фон. Текст и иконки остаются контрастными при отключённом размытии. Компонент LiquidBackground содержит отдельные векторные слои, не принимает клики и скрыт от скринридеров.

Cherry обозначает главное действие и выбранный раздел. Светлый Matcha сопровождает положительные статусы. Подписи статусов передают смысл независимо от цвета. Текст на светлом фоне использует тёмный Matcha. Закрытие окон, клавиатурный фокус и навигацию в контекстных меню обеспечивает Radix.

## Показатели и периоды

На главной администратор видит шесть показателей. Численность учеников, групп, тренеров, соревнований и заполнение мест относятся к текущей базе. Период определяет посещаемость, выручку и прирост зачислений. Неделя охватывает семь дней по выбранную дату включительно. Месяц и год начинаются с первого числа соответствующего периода. Конец периода — последний день выбранного месяца или сегодняшний день школы.

График посещаемости использует точки по дням с отметками. Нулевая посещаемость отображается при наличии отметок. Данные о количестве отметок приходят в `series[].marked` ответа `GET /api/v1/analytics`. В карточке ученика сводка отражает последние 20 записей журнала или все записи, если их меньше. Вкладка посещаемости открывает полную историю.

## Адаптивность

На широком экране недельный календарь выстраивает занятия в строки по часу начала. Параллельные занятия помещаются друг под другом. На планшете и телефоне используется список по дням. Для смартфона предусмотрены нижняя навигация, меню разделов, одноколоночные показатели и карточки записей. При системной настройке уменьшения движения переходы отключаются.


## Рабочие сценарии

В `frontend/src/styles/product.css` описаны рабочие очереди, шаги настройки, боковая панель и мобильные действия. Они используют общие переменные из `tokens.css`. Основная поверхность White `#FFFFFF`, акцент Cherry `#670626`, светлый фон успешного состояния Matcha `#BAD797` с тёмным текстом `#527333`. Рабочие списки, календарь и формы используют непрозрачную поверхность. Glass-эффекты сосредоточены на входе, навигации и всплывающих элементах.

При ширине от 900 px длительная работа с карточкой или журналом ведётся в боковой панели. На телефоне действия переносятся на несколько строк, вкладки карточки заменяются списком разделов. Окно подтверждения потери изменений сначала предлагает продолжить работу. При выходе из вкладки используется системный диалог браузера. Внутренние ссылки на карточки используют параметр `record`.

Очереди не зависят от периода графика. Срок для допусков и абонементов охватывает сегодня и следующие семь календарных дней школы. Незаполненные журналы выводятся за последние 30 дней и текущий день. Для незаполненного журнала достаточно одного пропуска отметки по текущему составу группы.
