import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/theme/app_theme.dart';
import 'package:agrisync/core/widgets/main_app_bar.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

double? _titleSize(WidgetTester tester) =>
    DefaultTextStyle.of(tester.element(find.text('Orders'))).style.fontSize;

Widget _screen() => Scaffold(
  appBar: const MainAppBar(title: 'Orders'),
  body: ListView(children: const [SizedBox(height: 3000)]),
);

void main() {
  testWidgets('the title of a tab shrinks on scroll and grows back', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(theme: AppTheme.light, home: _screen()),
    );
    expect(_titleSize(tester), AppText.largeTitle.fontSize);

    await tester.drag(find.byType(ListView), const Offset(0, -300));
    await tester.pumpAndSettle();
    expect(_titleSize(tester), AppText.title.fontSize);

    await tester.drag(find.byType(ListView), const Offset(0, 600));
    await tester.pumpAndSettle();
    expect(_titleSize(tester), AppText.largeTitle.fontSize);
  });

  testWidgets('changes at once when animations are off', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light,
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context).copyWith(disableAnimations: true),
          child: child!,
        ),
        home: _screen(),
      ),
    );
    await tester.drag(find.byType(ListView), const Offset(0, -300));
    await tester.pump();
    await tester.pump();
    expect(_titleSize(tester), AppText.title.fontSize);
  });

  testWidgets('has the usual title when there is a way back', (tester) async {
    final navigator = GlobalKey<NavigatorState>();
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light,
        navigatorKey: navigator,
        home: const SizedBox(),
      ),
    );
    navigator.currentState!.push(
      MaterialPageRoute<void>(builder: (_) => _screen()),
    );
    await tester.pumpAndSettle();
    expect(find.byType(BackButton), findsOneWidget);
    expect(_titleSize(tester), AppText.title.fontSize);
  });
}
