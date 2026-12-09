import 'dart:async';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/lot_state_chip.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// One lot in a list: on My stocks' In stock and Extra.
Widget lotRow(BuildContext context, StockLot lot) {
  final l10n = AppLocalizations.of(context);
  final format = context.format;
  return ListRow(
    title: lot.product,
    status: lotStateChip(l10n, lot.state),
    fact: l10n.quantityInLot(
      quantity: format.quantity(lot.remaining, lot.unit),
      code: lot.code,
    ),
    lines: [
      if (lot.bestBefore case final day?)
        l10n.bestBeforeOn(day: format.day(parseDay(day)))
      else
        l10n.stockedOn(day: format.day(parseDay(lot.stockedAt))),
    ],
    onTap: () => unawaited(context.push('/stocks/${lot.id}')),
  );
}
