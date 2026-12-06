import 'package:agrisync/app/app.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('opens on the start screen', (tester) async {
    await tester.pumpWidget(const ProviderScope(child: AgriSyncApp()));
    await tester.pumpAndSettle();

    expect(find.text('AgriSync'), findsOneWidget);
  });
}
