import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/brand_header.dart';
import 'package:agrisync/core/widgets/confirm_sheet.dart';
import 'package:agrisync/core/widgets/date_field.dart';
import 'package:agrisync/core/widgets/fade_in.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/labeled_field.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/number_field.dart';
import 'package:agrisync/core/widgets/progress_line.dart';
import 'package:agrisync/core/widgets/row_group.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../../helpers/pump.dart';

void main() {
  group('AppButton', () {
    testWidgets('runs its action', (tester) async {
      var taps = 0;
      await tester.pumpApp(
        AppButton.primary(label: 'Send', onPressed: () => taps++),
      );
      await tester.tap(find.text('Send'));
      expect(taps, 1);
    });

    testWidgets('ignores taps while busy', (tester) async {
      var taps = 0;
      await tester.pumpApp(
        AppButton.primary(label: 'Send', onPressed: () => taps++, busy: true),
      );
      await tester.tap(find.text('Send'));
      expect(taps, 0);
      expect(find.byType(CircularProgressIndicator), findsOneWidget);
    });
  });

  group('BrandHeader', () {
    for (final dark in [false, true]) {
      testWidgets('shows the logo and the tagline (dark: $dark)', (
        tester,
      ) async {
        await tester.pumpApp(const BrandHeader(), dark: dark);
        expect(find.text('From farm to buyer, in sync'), findsOneWidget);
        expect(find.bySemanticsLabel('AgriSync'), findsOneWidget);
        expect(
          find.textContaining(
            'connecting growers and buyers in one place.',
            findRichText: true,
          ),
          findsOneWidget,
        );
      });
    }

    testWidgets('fits at 200% text', (tester) async {
      await tester.pumpApp(const BrandHeader(), textScale: 2);
      expect(tester.takeException(), isNull);
    });
  });

  group('ListRow', () {
    testWidgets('opens from anywhere on the row', (tester) async {
      var taps = 0;
      await tester.pumpApp(
        ListRow(
          title: 'Tomatoes',
          lines: const ['120 kg'],
          status: const StatusChip(label: 'Accepted', tone: StatusTone.success),
          onTap: () => taps++,
        ),
      );
      await tester.tap(find.text('120 kg'));
      await tester.tap(find.text('Accepted'));
      expect(taps, 2);
    });

    testWidgets('puts the status at the right of a short title', (
      tester,
    ) async {
      await tester.pumpApp(
        ListRow(
          title: 'Leeks',
          status: const StatusChip(label: 'Accepted', tone: StatusTone.success),
          onTap: () {},
        ),
      );
      expect(tester.getTopRight(find.byType(StatusChip)).dx, 360 - 16);
    });
  });

  group('ListRow arrow', () {
    testWidgets('is on a row with an icon that opens something', (
      tester,
    ) async {
      await tester.pumpApp(
        Column(
          children: [
            ListRow(title: 'Profile', icon: Icons.person, onTap: () {}),
            ListRow(title: 'Leeks', onTap: () {}),
            ListRow(title: 'Locations', icon: Icons.place),
          ],
        ),
      );
      expect(find.byIcon(Icons.chevron_right), findsOneWidget);
    });
  });

  testWidgets('FadeIn and ProgressLine do not move with animations off', (
    tester,
  ) async {
    tester.turnAnimationsOff();
    await tester.pumpApp(
      const FadeIn(child: ProgressLine(label: 'Half', value: 0.5)),
    );
    expect(tester.widget<Opacity>(find.byType(Opacity)).opacity, 1);
    expect(
      tester
          .widget<LinearProgressIndicator>(find.byType(LinearProgressIndicator))
          .value,
      0.5,
    );
  });

  group('NumberField', () {
    Future<TextEditingController> type(
      WidgetTester tester,
      List<String> inputs, {
      bool money = false,
    }) async {
      final controller = TextEditingController();
      addTearDown(controller.dispose);
      await tester.pumpApp(
        money
            ? NumberField.money(
                label: 'Price',
                controller: controller,
                unit: 'Rs. per kg',
              )
            : NumberField.quantity(
                label: 'Quantity',
                controller: controller,
                unit: 'kg',
              ),
      );
      for (final input in inputs) {
        await tester.enterText(find.byType(TextField), input);
      }
      return controller;
    }

    testWidgets('shows its unit while empty', (tester) async {
      await type(tester, const []);
      expect(find.text('kg'), findsOneWidget);
    });

    testWidgets('puts short and long units at the same edge', (tester) async {
      await type(tester, const []);
      final short = tester.getTopRight(find.text('kg')).dx;
      await type(tester, const [], money: true);
      expect(tester.getTopRight(find.text('Rs. per kg')).dx, short);
    });

    testWidgets('quantities stop at 3 decimals', (tester) async {
      expect((await type(tester, ['12.345', '12.3456'])).text, '12.345');
    });

    testWidgets('money stops at 2 decimals', (tester) async {
      final controller = await type(tester, ['9.99', '9.999'], money: true);
      expect(controller.text, '9.99');
    });

    testWidgets('a comma becomes a point', (tester) async {
      expect((await type(tester, ['2,5'])).text, '2.5');
    });

    testWidgets('refuses letters and minus signs', (tester) async {
      expect((await type(tester, ['12', '12a', '-12'])).text, '12');
    });

    testWidgets('is read out with its label', (tester) async {
      await type(tester, const []);
      final field = tester
          .getSemantics(find.byType(LabeledField))
          .getSemanticsData();
      expect(field.label, contains('Quantity'));
      expect(field.flagsCollection.isTextField, isTrue);
    });
  });

  testWidgets('DateField returns the chosen day', (tester) async {
    DateTime? chosen;
    await tester.pumpApp(
      DateField(
        label: 'Delivery day',
        value: DateTime(2026, 12, 3),
        firstDate: DateTime(2026, 12),
        lastDate: DateTime(2026, 12, 31),
        onChanged: (day) => chosen = day,
      ),
    );
    await tester.tap(find.byType(InputDecorator));
    await tester.pumpAndSettle();
    await tester.tap(find.text('15'));
    await tester.tap(find.text('OK'));
    await tester.pumpAndSettle();
    expect(chosen, DateTime(2026, 12, 15));
  });

  testWidgets('ErrorState retries', (tester) async {
    var retries = 0;
    await tester.pumpApp(
      ErrorState(message: 'It failed.', onRetry: () => retries++),
    );
    await tester.tap(find.text('Try again'));
    expect(retries, 1);
  });

  testWidgets('FormErrors shows every message', (tester) async {
    await tester.pumpApp(const FormErrors(messages: ['One.', 'Two.']));
    expect(find.text('One.'), findsOneWidget);
    expect(find.text('Two.'), findsOneWidget);
  });

  testWidgets('LoadingRows tells screen readers it is loading', (tester) async {
    await tester.pumpApp(const LoadingRows());
    expect(find.bySemanticsLabel('Loading'), findsOneWidget);
  });

  testWidgets('LoadingRows lines up with real rows', (tester) async {
    await tester.pumpApp(
      Column(
        children: [
          const LoadingRows(count: 1),
          RowGroup(children: [ListRow(title: 'Leeks')]),
        ],
      ),
    );
    final bar = find.descendant(
      of: find.byType(LoadingRows),
      matching: find.byType(FractionallySizedBox),
    );
    expect(
      tester.getTopLeft(bar.first).dx,
      tester.getTopLeft(find.text('Leeks')).dx,
    );
  });

  group('showConfirmSheet', () {
    Future<bool?> answer(
      WidgetTester tester,
      Future<void> Function() act,
    ) async {
      bool? result;
      await tester.pumpApp(
        Builder(
          builder: (context) => TextButton(
            onPressed: () async => result = await showConfirmSheet(
              context,
              title: 'Accept this request?',
              facts: const ['120 kg of tomatoes.'],
              confirmLabel: 'Accept request',
            ),
            child: const Text('open'),
          ),
        ),
      );
      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();
      expect(find.text('120 kg of tomatoes.'), findsOneWidget);
      await act();
      await tester.pumpAndSettle();
      return result;
    }

    testWidgets('true when confirmed', (tester) async {
      final result = await answer(
        tester,
        () => tester.tap(find.text('Accept request')),
      );
      expect(result, isTrue);
    });

    testWidgets('false for "Not now"', (tester) async {
      final result = await answer(
        tester,
        () => tester.tap(find.text('Not now')),
      );
      expect(result, isFalse);
    });

    testWidgets('false when dismissed', (tester) async {
      final result = await answer(
        tester,
        () => tester.tapAt(const Offset(20, 20)),
      );
      expect(result, isFalse);
    });
  });
}
