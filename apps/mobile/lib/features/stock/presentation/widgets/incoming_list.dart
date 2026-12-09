import 'dart:async';

import 'package:agrisync/app/destinations.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/widgets/async_list.dart';
import 'package:agrisync/core/widgets/crop_text.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/piece_status_chip.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/features/stock/application/incoming_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// What is still to come: deliveries to receive and, for a supplier, crops to
/// harvest.
class IncomingList extends ConsumerWidget {
  const IncomingList({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return AsyncList<SellerIncoming>(
      value: ref.watch(incomingProvider),
      onRefresh: () => ref.refresh(incomingProvider.future),
      empty: EmptyState(
        icon: Destination.stocks.icon,
        message: l10n.incomingEmpty,
      ),
      itemBuilder: _row,
    );
  }

  Widget _row(BuildContext context, SellerIncoming item) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final quantity = format.quantity(item.quantity, item.unit);
    final day = format.day(parseDay(item.date));
    final crop = item.kind == SellerIncomingKind.produce;
    return ListRow(
      title: item.product,
      status: _status(l10n, item),
      fact: crop
          ? l10n.cropExpected(quantity: quantity)
          : l10n.quantityFrom(quantity: quantity, name: item.supplierName),
      lines: [
        if (crop)
          l10n.dueOwnCrop(day: day)
        else if (item.orderBuyer case final buyer?)
          l10n.dueForOrder(day: day, name: buyer)
        else
          l10n.dueForStock(day: day),
      ],
      onTap: () {
        // A harvest is recorded on the crop itself, over on My produce.
        if (crop) return context.go('/produce/${item.id}');
        unawaited(context.push('/incoming/${item.id}'));
      },
    );
  }

  /// Nothing for a purchase, which is always agreed by the time it's here.
  StatusChip? _status(AppLocalizations l10n, SellerIncoming item) {
    if (item.cropStatus case final status?) {
      return cropStatusChip(l10n, ProducePlanStatus.fromJson(status.toJson()));
    }
    if (item.status == SellerIncomingStatus.pending ||
        item.status == SellerIncomingStatus.confirmed) {
      return pieceStatusChip(l10n, item.status.toJson());
    }
    return null;
  }
}
