import 'package:agrisync/app/app.dart';
import 'package:agrisync/app/router.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import '../helpers/auth_fakes.dart';
import '../helpers/pump.dart';

/// Opens every gallery page on a small phone. Text that doesn't fit fails the
/// test.
void main() {
  for (final page in [
    '',
    '/list',
    '/detail',
    '/form',
    '/buttons',
    '/states',
    '/brand',
    '/charts',
  ]) {
    for (final textScale in [1.0, 2.0]) {
      testWidgets('gallery$page fits at ${textScale}x text', (tester) async {
        tester.useSmallPhone(textScale: textScale);
        final container = ProviderContainer(
          overrides: [
            keyValueStorageProvider.overrideWithValue(MemoryStorage()),
          ],
        );
        addTearDown(container.dispose);
        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: const AgriSyncApp(),
          ),
        );
        container.read(routerProvider).go('/gallery$page');
        // Not pumpAndSettle: the busy button's spinner never stops.
        await tester.pump();
        await tester.pump(const Duration(seconds: 1));

        expect(tester.takeException(), isNull);
        await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
        await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
      });
    }
  }
}
