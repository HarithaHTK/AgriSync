import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:material_ui/material_ui.dart';

/// Turns the design tokens into Material themes, so standard Material widgets
/// look right without styling them one by one.
abstract final class AppTheme {
  static final ThemeData light = _build(AppColors.light, Brightness.light);
  static final ThemeData dark = _build(AppColors.dark, Brightness.dark);

  static ThemeData _build(AppColors c, Brightness brightness) {
    final buttonShape = const RoundedRectangleBorder(
      borderRadius: Corners.control,
    );
    OutlineInputBorder fieldBorder(Color color, {double width = 1}) =>
        OutlineInputBorder(
          borderRadius: Corners.control,
          borderSide: BorderSide(color: color, width: width),
        );

    return ThemeData(
      colorScheme: _scheme(c, brightness),
      extensions: [c],
      scaffoldBackgroundColor: c.background,
      textTheme: _textTheme.apply(bodyColor: c.text, displayColor: c.text),
      appBarTheme: AppBarThemeData(
        backgroundColor: c.background,
        foregroundColor: c.text,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        titleTextStyle: AppText.title.copyWith(color: c.text),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: const Size(Sizes.touch, Sizes.button),
          textStyle: AppText.button,
          shape: buttonShape,
          elevation: 0,
          disabledBackgroundColor: c.neutral.background,
          disabledForegroundColor: c.textMuted,
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          minimumSize: const Size(Sizes.touch, Sizes.button),
          foregroundColor: c.text,
          textStyle: AppText.button,
          shape: buttonShape,
          side: BorderSide(color: c.controlBorder),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          minimumSize: const Size(Sizes.touch, Sizes.touch),
          textStyle: AppText.button,
          shape: buttonShape,
        ),
      ),
      iconButtonTheme: IconButtonThemeData(
        style: IconButton.styleFrom(
          minimumSize: const Size(Sizes.touch, Sizes.touch),
          shape: buttonShape,
        ),
      ),
      floatingActionButtonTheme: FloatingActionButtonThemeData(
        backgroundColor: c.primary,
        foregroundColor: c.onPrimary,
        elevation: 0,
        focusElevation: 0,
        hoverElevation: 0,
        highlightElevation: 0,
        shape: buttonShape,
        extendedTextStyle: AppText.button,
      ),
      inputDecorationTheme: InputDecorationThemeData(
        filled: true,
        fillColor: c.surface,
        contentPadding: const EdgeInsets.all(Space.lg),
        hintStyle: AppText.body.copyWith(color: c.textMuted),
        suffixStyle: AppText.body.copyWith(color: c.textMuted),
        errorStyle: AppText.small.copyWith(color: c.danger.text),
        errorMaxLines: 3,
        enabledBorder: fieldBorder(c.controlBorder),
        disabledBorder: fieldBorder(c.border),
        focusedBorder: fieldBorder(c.primary, width: 2),
        errorBorder: fieldBorder(c.danger.text),
        focusedErrorBorder: fieldBorder(c.danger.text, width: 2),
      ),
      dividerTheme: DividerThemeData(color: c.border, thickness: 1, space: 1),
      cardTheme: CardThemeData(
        color: c.surface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: Corners.card,
          side: BorderSide(color: c.border),
        ),
      ),
      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: c.surface,
        modalBackgroundColor: c.surface,
        elevation: 0,
        modalElevation: 0,
        shape: const RoundedRectangleBorder(borderRadius: Corners.sheet),
        showDragHandle: true,
        dragHandleColor: c.controlBorder,
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: c.surface,
        elevation: 0,
        indicatorColor: c.primarySoft,
        iconTheme: WidgetStateProperty.resolveWith(
          (states) => IconThemeData(
            size: Sizes.icon,
            color: states.contains(WidgetState.selected)
                ? c.primary
                : c.textMuted,
          ),
        ),
        labelTextStyle: WidgetStateProperty.resolveWith(
          (states) => AppText.navigation.copyWith(
            color: states.contains(WidgetState.selected)
                ? c.primary
                : c.textMuted,
          ),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        elevation: 0,
        backgroundColor: c.text,
        contentTextStyle: AppText.body.copyWith(color: c.background),
        shape: buttonShape,
      ),
      progressIndicatorTheme: ProgressIndicatorThemeData(
        color: c.primary,
        linearTrackColor: c.border,
      ),
    );
  }

  /// Sets every role by hand. `ColorScheme.fromSeed` would tint the greys.
  static ColorScheme _scheme(AppColors c, Brightness brightness) => ColorScheme(
    brightness: brightness,
    primary: c.primary,
    onPrimary: c.onPrimary,
    primaryContainer: c.neutral.background,
    onPrimaryContainer: c.text,
    secondary: c.primary,
    onSecondary: c.onPrimary,
    secondaryContainer: c.neutral.background,
    onSecondaryContainer: c.text,
    error: c.danger.text,
    onError: c.danger.background,
    errorContainer: c.danger.background,
    onErrorContainer: c.danger.text,
    surface: c.surface,
    onSurface: c.text,
    onSurfaceVariant: c.textMuted,
    outline: c.controlBorder,
    outlineVariant: c.border,
    inverseSurface: c.text,
    onInverseSurface: c.background,
    surfaceTint: Colors.transparent,
  );

  static final TextTheme _textTheme = const TextTheme(
    headlineLarge: AppText.title,
    headlineMedium: AppText.title,
    headlineSmall: AppText.title,
    titleLarge: AppText.title,
    titleMedium: AppText.heading,
    titleSmall: AppText.label,
    bodyLarge: AppText.body,
    bodyMedium: AppText.body,
    bodySmall: AppText.small,
    labelLarge: AppText.button,
    labelMedium: AppText.label,
    labelSmall: AppText.label,
  );
}
