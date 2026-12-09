import 'dart:async';

import 'package:agrisync/app/destinations.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/widgets/async_list.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/supply_status_chip.dart';
import 'package:agrisync/features/stock/application/incoming_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// A buyer's supplies that are still to come.
class DeliveryList extends ConsumerWidget {
  const DeliveryList({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return AsyncList<IncomingSupply>(
      value: ref.watch(deliveriesProvider),
      onRefresh: () => ref.refresh(deliveriesProvider.future),
      empty: EmptyState(
        icon: Destination.stocks.icon,
        message: l10n.deliveriesEmpty,
      ),
      itemBuilder: _row,
    );
  }

  Widget _row(BuildContext context, IncomingSupply delivery) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    return ListRow(
      title: delivery.product,
      status: supplyStatusChip(l10n, delivery.status.toJson()),
      fact: l10n.quantityFrom(
        quantity: format.quantity(delivery.quantity, delivery.unit),
        name: delivery.supplierName,
      ),
      lines: [l10n.expectedOn(day: format.day(parseDay(delivery.date)))],
      onTap: () => unawaited(context.push('/incoming/${delivery.id}')),
    );
  }
}
