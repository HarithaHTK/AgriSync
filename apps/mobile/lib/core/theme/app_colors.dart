import 'package:material_ui/material_ui.dart';

/// What a status means, independent of its colour.
enum StatusTone { success, warning, danger, info, neutral }

/// Background and text colour of a status.
@immutable
class ToneColors {
  const ToneColors({required this.background, required this.text});

  final Color background;
  final Color text;

  static ToneColors lerp(ToneColors a, ToneColors b, double t) => ToneColors(
    background: Color.lerp(a.background, b.background, t)!,
    text: Color.lerp(a.text, b.text, t)!,
  );
}

/// Colours of chart series, the same hues as the web portal's charts. Never
/// used for anything but charts.
@immutable
class ChartColors {
  const ChartColors({
    required this.green,
    required this.blue,
    required this.lightBlue,
    required this.yellow,
    required this.orange,
    required this.red,
    required this.teal,
    required this.indigo,
    required this.grid,
  });

  final Color green;
  final Color blue;
  final Color lightBlue;
  final Color yellow;
  final Color orange;
  final Color red;
  final Color teal;
  final Color indigo;

  /// Lines behind the bars.
  final Color grid;

  /// For series that have no meaning of their own, such as one per product.
  List<Color> get series => [green, blue, orange, teal, indigo];

  static ChartColors lerp(ChartColors a, ChartColors b, double t) {
    Color mix(Color x, Color y) => Color.lerp(x, y, t)!;
    return ChartColors(
      green: mix(a.green, b.green),
      blue: mix(a.blue, b.blue),
      lightBlue: mix(a.lightBlue, b.lightBlue),
      yellow: mix(a.yellow, b.yellow),
      orange: mix(a.orange, b.orange),
      red: mix(a.red, b.red),
      teal: mix(a.teal, b.teal),
      indigo: mix(a.indigo, b.indigo),
      grid: mix(a.grid, b.grid),
    );
  }
}

/// Every colour in the app. The values are documented in
/// `docs/design-system.md`; read them in widgets with `context.colors`.
@immutable
class AppColors extends ThemeExtension<AppColors> {
  const AppColors({
    required this.background,
    required this.surface,
    required this.border,
    required this.controlBorder,
    required this.text,
    required this.textMuted,
    required this.primary,
    required this.onPrimary,
    required this.primarySoft,
    required this.success,
    required this.warning,
    required this.danger,
    required this.info,
    required this.neutral,
    required this.chart,
  });

  static const light = AppColors(
    background: Color(0xFFFAFAFA),
    surface: Color(0xFFFFFFFF),
    border: Color(0xFFE4E4E7),
    controlBorder: Color(0xFF8C8C95),
    text: Color(0xFF18181B),
    textMuted: Color(0xFF71717A),
    primary: Color(0xFF347614),
    onPrimary: Color(0xFFFFFFFF),
    primarySoft: Color(0xFFE3F1DB),
    success: ToneColors(background: Color(0xFFDCFCE7), text: Color(0xFF166534)),
    warning: ToneColors(background: Color(0xFFFEF3C7), text: Color(0xFF92400E)),
    danger: ToneColors(background: Color(0xFFFEE2E2), text: Color(0xFF991B1B)),
    info: ToneColors(background: Color(0xFFDBEAFE), text: Color(0xFF1E40AF)),
    neutral: ToneColors(background: Color(0xFFE4E4E7), text: Color(0xFF3F3F46)),
    chart: ChartColors(
      green: Color(0xFF22C55E),
      blue: Color(0xFF3B82F6),
      lightBlue: Color(0xFF60A5FA),
      yellow: Color(0xFFEAB308),
      orange: Color(0xFFFB923C),
      red: Color(0xFFEF4444),
      teal: Color(0xFF14B8A6),
      indigo: Color(0xFF818CF8),
      grid: Color(0xFFE4E4E7),
    ),
  );

  static const dark = AppColors(
    background: Color(0xFF09090B),
    surface: Color(0xFF18181B),
    border: Color(0xFF27272A),
    controlBorder: Color(0xFF71717A),
    text: Color(0xFFFAFAFA),
    textMuted: Color(0xFFA1A1AA),
    primary: Color(0xFF6BBF3B),
    onPrimary: Color(0xFF0B1F06),
    primarySoft: Color(0xFF1E3314),
    success: ToneColors(background: Color(0xFF052E16), text: Color(0xFF86EFAC)),
    warning: ToneColors(background: Color(0xFF451A03), text: Color(0xFFFCD34D)),
    danger: ToneColors(background: Color(0xFF450A0A), text: Color(0xFFFCA5A5)),
    info: ToneColors(background: Color(0xFF172554), text: Color(0xFF93C5FD)),
    neutral: ToneColors(background: Color(0xFF27272A), text: Color(0xFFD4D4D8)),
    chart: ChartColors(
      green: Color(0xFF4ADE80),
      blue: Color(0xFF60A5FA),
      lightBlue: Color(0xFF93C5FD),
      yellow: Color(0xFFFACC15),
      orange: Color(0xFFFB923C),
      red: Color(0xFFF87171),
      teal: Color(0xFF2DD4BF),
      indigo: Color(0xFFA5B4FC),
      grid: Color(0xFF27272A),
    ),
  );

  final Color background;
  final Color surface;
  final Color border;
  final Color controlBorder;
  final Color text;
  final Color textMuted;
  final Color primary;
  final Color onPrimary;

  /// Behind the icon of the selected tab.
  final Color primarySoft;
  final ToneColors success;
  final ToneColors warning;
  final ToneColors danger;
  final ToneColors info;
  final ToneColors neutral;

  /// Only for charts.
  final ChartColors chart;

  ToneColors tone(StatusTone tone) => switch (tone) {
    StatusTone.success => success,
    StatusTone.warning => warning,
    StatusTone.danger => danger,
    StatusTone.info => info,
    StatusTone.neutral => neutral,
  };

  /// The palette is fixed: change a token above, not at the point of use.
  @override
  AppColors copyWith() => this;

  @override
  AppColors lerp(AppColors? other, double t) {
    if (other == null) return this;
    Color mix(Color a, Color b) => Color.lerp(a, b, t)!;
    return AppColors(
      background: mix(background, other.background),
      surface: mix(surface, other.surface),
      border: mix(border, other.border),
      controlBorder: mix(controlBorder, other.controlBorder),
      text: mix(text, other.text),
      textMuted: mix(textMuted, other.textMuted),
      primary: mix(primary, other.primary),
      onPrimary: mix(onPrimary, other.onPrimary),
      primarySoft: mix(primarySoft, other.primarySoft),
      success: ToneColors.lerp(success, other.success, t),
      warning: ToneColors.lerp(warning, other.warning, t),
      danger: ToneColors.lerp(danger, other.danger, t),
      info: ToneColors.lerp(info, other.info, t),
      neutral: ToneColors.lerp(neutral, other.neutral, t),
      chart: ChartColors.lerp(chart, other.chart, t),
    );
  }
}

extension AppColorsContext on BuildContext {
  AppColors get colors => Theme.of(this).extension<AppColors>()!;
}
