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
    );
  }
}

extension AppColorsContext on BuildContext {
  AppColors get colors => Theme.of(this).extension<AppColors>()!;
}
