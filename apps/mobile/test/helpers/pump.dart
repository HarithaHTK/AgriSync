import 'package:agrisync/core/theme/app_theme.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

extension PumpApp on WidgetTester {
  /// Shows [child] in a themed, localized app on a small (360 wide) phone.
  Future<void> pumpApp(
    Widget child, {
    double textScale = 1,
    bool dark = false,
  }) async {
    useSmallPhone(textScale: textScale);
    await pumpWidget(
      MaterialApp(
        theme: dark ? AppTheme.dark : AppTheme.light,
        localizationsDelegates: const [
          AppLocalizations.delegate,
          ...GlobalMaterialLocalizations.delegates,
        ],
        supportedLocales: AppLocalizations.supportedLocales,
        home: Scaffold(body: SingleChildScrollView(child: child)),
      ),
    );
    await pump();
  }

  /// As for someone who turned animations off, so `pumpAndSettle` can settle
  /// while the AI is working.
  void turnAnimationsOff() {
    platformDispatcher.accessibilityFeaturesTestValue =
        const FakeAccessibilityFeatures(disableAnimations: true);
    addTearDown(platformDispatcher.clearAccessibilityFeaturesTestValue);
  }

  void useSmallPhone({double textScale = 1}) {
    view.devicePixelRatio = 1;
    view.physicalSize = const Size(360, 720);
    platformDispatcher.textScaleFactorTestValue = textScale;
    addTearDown(view.reset);
    addTearDown(platformDispatcher.clearTextScaleFactorTestValue);
  }
}

extension PumpScreen on WidgetTester {
  /// Shows a whole screen (one with its own Scaffold) with [overrides].
  Future<void> pumpScreen(
    Widget screen, {
    List<Override> overrides = const [],
    double textScale = 1,
  }) async {
    useSmallPhone(textScale: textScale);
    await pumpWidget(
      ProviderScope(
        retry: (count, error) => null,
        overrides: overrides,
        child: MaterialApp(
          theme: AppTheme.light,
          localizationsDelegates: const [
            AppLocalizations.delegate,
            ...GlobalMaterialLocalizations.delegates,
          ],
          supportedLocales: AppLocalizations.supportedLocales,
          home: screen,
        ),
      ),
    );
    await pump();
  }
}
