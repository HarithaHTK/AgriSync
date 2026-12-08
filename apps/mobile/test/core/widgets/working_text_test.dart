import 'package:agrisync/core/widgets/working_text.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/pump.dart';

void main() {
  List<double> dots(WidgetTester tester) => [
    for (final fade in tester.widgetList<FadeTransition>(
      find.descendant(
        of: find.byType(WorkingText),
        matching: find.byType(FadeTransition),
      ),
    ))
      fade.opacity.value,
  ];

  testWidgets('the dots fade in turn, over and over', (tester) async {
    await tester.pumpApp(const WorkingText('Thinking'));
    expect(find.text('Thinking'), findsOneWidget);
    for (var round = 0; round < 2; round++) {
      for (var brightest = 0; brightest < 3; brightest++) {
        // The first is brightest a third of the way through a turn of 1.2 s,
        // and each of the others 0.2 s after the one before.
        await tester.pump(
          Duration(
            milliseconds: switch (brightest) {
              0 => round == 0 ? 400 : 800,
              _ => 200,
            },
          ),
        );
        final now = dots(tester);
        expect(now, hasLength(3));
        expect(now[brightest], closeTo(1, 0.01));
        expect(now.where((opacity) => opacity > 0.9), hasLength(1));
      }
    }
  });

  testWidgets('they stay still when animations are off', (tester) async {
    tester.turnAnimationsOff();
    await tester.pumpApp(const WorkingText('Thinking'));
    expect(dots(tester), isEmpty);
    expect(tester.hasRunningAnimations, isFalse);
  });

  testWidgets('fits at 200% text', (tester) async {
    tester.turnAnimationsOff();
    await tester.pumpApp(
      const WorkingText('Reading your data, which can take a little while'),
      textScale: 2,
    );
    expect(tester.takeException(), isNull);
  });
}
