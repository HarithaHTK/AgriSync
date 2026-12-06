import 'package:agrisync/core/theme/app_theme.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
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

  void useSmallPhone({double textScale = 1}) {
    view.devicePixelRatio = 1;
    view.physicalSize = const Size(360, 720);
    platformDispatcher.textScaleFactorTestValue = textScale;
    addTearDown(view.reset);
    addTearDown(platformDispatcher.clearTextScaleFactorTestValue);
  }
}
