import 'dart:async';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/order_state.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/action_scaffold.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/audience_field.dart';
import 'package:agrisync/core/widgets/confirm_sheet.dart';
import 'package:agrisync/core/widgets/detail_header.dart';
import 'package:agrisync/core/widgets/detail_row.dart';
import 'package:agrisync/core/widgets/fact_panel.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/order_chips.dart';
import 'package:agrisync/core/widgets/piece_status_chip.dart';
import 'package:agrisync/core/widgets/progress_line.dart';
import 'package:agrisync/core/widgets/publish_sheet.dart';
import 'package:agrisync/core/widgets/row_group.dart';
import 'package:agrisync/core/widgets/section.dart';
import 'package:agrisync/features/orders/application/orders_controller.dart';
import 'package:agrisync/features/orders/presentation/widgets/order_loader.dart';
import 'package:agrisync/features/requests/application/received_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// One order: what is owed, what fills it, and what to do next.
class OrderScreen extends StatelessWidget {
  const OrderScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context) =>
      OrderLoader(id: id, builder: (context, order) => _Order(order));
}

class _Order extends ConsumerStatefulWidget {
  const _Order(this.order);

  final SellerOrder order;

  @override
  ConsumerState<_Order> createState() => _OrderState();
}

class _OrderState extends ConsumerState<_Order> {
  /// The status being sent, so that its button shows it.
  SellerOrderStatus? _sending;

  /// Whether the order is being put on the market.
  bool _asking = false;

  SellerOrder get _order => widget.order;

  Future<void> _askMarket() async {
    final l10n = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final controller = ref.read(orderControllerProvider.notifier);
    final visibleTo = await showPublishSheet(
      context,
      facts: [
        l10n.askMarketFact(
          quantity: context.format.quantity(_order.unassigned, _order.unit),
          product: _order.product,
        ),
      ],
      initial: {MarketRole.supplier},
    );
    if (visibleTo == null || !mounted) return;
    setState(() {
      _asking = true;
      _sending = null;
    });
    final saved = await controller.askMarket(_order.id, visibleTo);
    if (mounted) setState(() => _asking = false);
    if (saved) {
      messenger.showSnackBar(SnackBar(content: Text(l10n.offerAdded)));
    }
  }

  Future<void> _setStatus(SellerOrderStatus status, String done) async {
    final messenger = ScaffoldMessenger.of(context);
    final controller = ref.read(orderControllerProvider.notifier);
    setState(() => _sending = status);
    final saved = await controller.setStatus(_order.id, status);
    if (saved) messenger.showSnackBar(SnackBar(content: Text(done)));
  }

  Future<void> _deliver() async {
    final l10n = AppLocalizations.of(context);
    final confirmed = await showConfirmSheet(
      context,
      title: l10n.deliverTitle,
      facts: [
        l10n.deliverFact(
          quantity: context.format.quantity(_order.quantity, _order.unit),
          product: _order.product,
          name: _order.buyerName,
        ),
        if (_order.buyerPieceStatus != null)
          l10n.deliverPieceFact
        else if (_order.source == SellerOrderSource.market)
          l10n.deliverMarketFact,
        l10n.cannotBeUndone,
      ],
      confirmLabel: l10n.markDelivered,
    );
    if (!confirmed || !mounted) return;
    await _setStatus(SellerOrderStatus.delivered, l10n.orderDeliveredDone);
  }

  Future<void> _cancel() async {
    final l10n = AppLocalizations.of(context);
    final supplierParts = _order.pieces.any(
      (piece) =>
          piece.status == OrderPieceStatus.pending ||
          piece.status == OrderPieceStatus.confirmed,
    );
    final confirmed = await showConfirmSheet(
      context,
      title: l10n.cancelOrderTitle,
      facts: [
        if (_order.buyerPieceStatus != null)
          l10n.cancelPieceFact
        else if (_order.source == SellerOrderSource.market)
          l10n.cancelMarketFact,
        if (_order.stock.isNotEmpty) l10n.cancelStockFact,
        if (supplierParts) l10n.cancelSuppliersFact,
        l10n.cannotBeUndone,
      ],
      confirmLabel: l10n.cancelOrder,
      danger: true,
    );
    if (!confirmed || !mounted) return;
    await _setStatus(SellerOrderStatus.cancelled, l10n.orderCancelledDone);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final send = ref.watch(orderControllerProvider);
    final order = _order;
    final open = isOpenOrder(order);
    final risk = orderRisk(l10n, order);
    final short = order.unassigned > 0;
    // Nothing more is sourced for a buyer who no longer wants it.
    final unwanted = isUnwanted(order);
    final role = ref.watch(sessionProvider).value?.role;
    final trades = role == Role.seller || role == Role.supplier;
    // Buyers only have orders for stock they sold; they can't split them.
    final canSource = open && short && !unwanted && trades;
    final canReceive = open && trades;
    final muted = AppText.small.copyWith(color: context.colors.textMuted);
    String quantity(num value) => format.quantity(value, order.unit);
    String day(String value) => format.day(parseDay(value));
    bool sending(SellerOrderStatus status) => send.busy && _sending == status;

    return ActionScaffold(
      title: l10n.detailOrder,
      actions: [
        if (open && short && !unwanted)
          AppButton.primary(
            label: l10n.assignStock,
            onPressed: send.busy
                ? null
                : () => unawaited(context.push('/orders/${order.id}/assign')),
          ),
        if (open && !short && !unwanted)
          AppButton.primary(
            label: l10n.markDelivered,
            busy: sending(SellerOrderStatus.delivered),
            onPressed: send.busy ? null : () => unawaited(_deliver()),
          ),
        if (order.status == SellerOrderStatus.inProgress && !unwanted)
          AppButton.secondary(
            label: l10n.markReady,
            busy: sending(SellerOrderStatus.ready),
            onPressed: send.busy
                ? null
                : () => unawaited(
                    _setStatus(SellerOrderStatus.ready, l10n.orderReadyDone),
                  ),
          ),
      ],
      children: [
        if (send.failure case final failure?) ...[
          FormErrors(messages: failure.messages(l10n)),
          const SizedBox(height: Space.lg),
        ],
        DetailHeader(
          title: order.product,
          figure: quantity(order.quantity),
          status: [orderStatusChip(l10n, order.status), ?risk?.chip],
        ),
        if (risk != null) ...[
          const SizedBox(height: Space.md),
          Text(risk.explanation, style: AppText.body),
        ],
        const SizedBox(height: Space.lg),
        FactPanel(
          children: [
            DetailRow(label: l10n.forLabel, value: order.buyerName),
            if (order.trader?.phone case final phone? when phone.isNotEmpty)
              DetailRow(label: l10n.phoneLabel, value: phone),
            DetailRow(label: l10n.deliveryDayLabel, value: day(order.date)),
            if (order.deliveredAt case final delivered?)
              DetailRow(
                label: l10n.deliveredOnLabel,
                value: format.day(delivered.toLocal()),
              ),
            DetailRow(
              label: l10n.priceLabel,
              value: format.unitPrice(order.unitPrice, order.unit),
            ),
            DetailRow(
              label: l10n.orderValueLabel,
              value: format.money(order.revenue),
            ),
          ],
        ),
        if (open) ...[
          const SizedBox(height: Space.lg),
          ProgressLine(
            label: l10n.sourcedOf(
              sourced: quantity(order.assigned),
              total: quantity(order.quantity),
            ),
            value: order.quantity == 0 ? 0 : order.assigned / order.quantity,
          ),
          const SizedBox(height: Space.sm),
          if (short)
            DetailRow(
              label: l10n.toSourceLabel,
              value: quantity(order.unassigned),
            ),
        ],
        if (open && short && !unwanted)
          Text(l10n.sourceBeforeDelivering, style: muted),
        if (canSource)
          Section(
            title: l10n.getTheRest,
            children: [
              AppButton.secondary(
                label: l10n.addSupplier,
                onPressed: send.busy
                    ? null
                    : () => unawaited(
                        context.push('/orders/${order.id}/supplier'),
                      ),
              ),
              if (order.post == null)
                AppButton.secondary(
                  label: l10n.askTheMarket,
                  busy: send.busy && _asking,
                  onPressed: send.busy ? null : () => unawaited(_askMarket()),
                ),
              if (order.post case final post?
                  when post.status == FeedPostStatus.open)
                Text(
                  l10n.onMarketFor(
                    audience: [
                      for (final role in post.visibleTo)
                        marketRoleLabel(l10n, role),
                    ].join(', '),
                  ),
                  style: muted,
                ),
            ],
          ),
        if (order.pendingRequests > 0)
          Section(
            title: l10n.fromSuppliers,
            children: [
              RowGroup(
                inset: false,
                children: [
                  ListRow(
                    title: l10n.requestsAwaitingYou(
                      count: order.pendingRequests.toInt(),
                    ),
                    onTap: () {
                      invalidateReceived(ref.invalidate);
                      unawaited(context.push('/received'));
                    },
                  ),
                ],
              ),
            ],
          ),
        if (order.stock.isNotEmpty)
          Section(
            title: l10n.fromYourStock,
            children: [
              for (final allocation in order.stock)
                for (final line in allocation.lines)
                  DetailRow(
                    label: line.lotCode,
                    value: quantity(line.quantity),
                  ),
            ],
          ),
        if (order.pieces.isNotEmpty)
          Section(
            title: order.pendingRequests > 0
                ? l10n.supplierParts
                : l10n.fromSuppliers,
            children: [
              for (final piece in order.pieces)
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  spacing: Space.xs,
                  children: [
                    Text(
                      l10n.quantityFrom(
                        quantity: quantity(piece.quantity),
                        name: piece.supplierName,
                      ),
                      style: AppText.body,
                    ),
                    Text(day(piece.date), style: muted),
                    if (piece.unitPrice case final price?)
                      Text(
                        l10n.youPayPrice(
                          price: format.unitPrice(price, order.unit),
                        ),
                        style: muted,
                      ),
                    if (piece.supplierPhone case final phone?
                        when phone.isNotEmpty)
                      Text(phone, style: muted),
                    pieceStatusChip(l10n, piece.status.toJson()),
                    if (canReceive &&
                        (piece.status == OrderPieceStatus.pending ||
                            piece.status == OrderPieceStatus.confirmed))
                      TextButton(
                        style: TextButton.styleFrom(padding: EdgeInsets.zero),
                        onPressed: send.busy
                            ? null
                            : () => unawaited(
                                context.push('/incoming/${piece.id}'),
                              ),
                        child: Text(l10n.receiveFrom(name: piece.supplierName)),
                      ),
                  ],
                ),
            ],
          ),
        if (order.notes case final notes? when notes.isNotEmpty)
          Section(
            title: l10n.notesLabel,
            children: [Text(notes, style: AppText.body)],
          ),
        if (open) ...[
          const SizedBox(height: Space.xl),
          // Below the rest, away from the everyday buttons.
          AppButton.danger(
            label: l10n.cancelOrder,
            busy: sending(SellerOrderStatus.cancelled),
            onPressed: send.busy ? null : () => unawaited(_cancel()),
          ),
        ],
      ],
    );
  }
}
