import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/row_group.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../../helpers/pump.dart';

void main() {
  testWidgets('puts a divider between rows, and none after the last', (
    tester,
  ) async {
    await tester.pumpApp(
      RowGroup(
        children: [
          ListRow(title: 'Leeks', fact: '100 kg'),
          ListRow(title: 'Carrot', fact: '200 kg'),
          ListRow(title: 'Beans', fact: '300 kg'),
        ],
      ),
    );
    expect(tester.takeException(), isNull);
    expect(find.byType(Divider), findsNWidgets(2));
    expect(find.text('100 kg'), findsOneWidget);
  });

  testWidgets('stays off the edges unless told not to', (tester) async {
    await tester.pumpApp(RowGroup(children: [ListRow(title: 'Leeks')]));
    final inset = tester.getTopLeft(find.byType(ListRow)).dx;
    await tester.pumpApp(
      RowGroup(inset: false, children: [ListRow(title: 'Leeks')]),
    );
    expect(inset - tester.getTopLeft(find.byType(ListRow)).dx, 16);
  });
}
