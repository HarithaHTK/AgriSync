import 'dart:async';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/order_state.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/order_chips.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// One order in a list: on Orders, and on My stocks' Outgoing and Released.
Widget orderRow(BuildContext context, SellerOrder order) {
  final l10n = AppLocalizations.of(context);
  final format = context.format;
  final day = format.day(parseDay(order.date));
  final open = isOpenOrder(order);
  return ListRow(
    title: order.product,
    status: orderRisk(l10n, order)?.chip ?? orderStatusChip(l10n, order.status),
    fact: l10n.quantityFor(
      quantity: format.quantity(order.quantity, order.unit),
      name: order.buyerName,
    ),
    lines: [
      if (order.deliveredAt case final delivered?)
        l10n.deliveredOn(day: format.day(delivered.toLocal()))
      else if (open && order.unassigned > 0)
        l10n.deliverOnShort(
          day: day,
          quantity: format.quantity(order.unassigned, order.unit),
        )
      else
        l10n.deliverOn(day: day),
    ],
    onTap: () => unawaited(context.push('/orders/${order.id}')),
  );
}
