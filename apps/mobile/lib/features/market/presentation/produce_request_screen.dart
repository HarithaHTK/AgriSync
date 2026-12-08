import 'dart:async';

import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/format/parse_decimal.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/action_scaffold.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/date_field.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/labeled_field.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/number_field.dart';
import 'package:agrisync/features/market/application/produce_market_controller.dart';
import 'package:agrisync/features/market/presentation/widgets/market_offer_loader.dart';
import 'package:agrisync/features/market/presentation/widgets/market_offer_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// The choice that isn't one of your orders.
const _ownStock = 'stock';

/// Asking for some of an offer, for one of your orders or your own stock.
class ProduceRequestScreen extends StatelessWidget {
  const ProduceRequestScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context) => MarketOfferLoader(
    id: id,
    builder: (context, offer) => _WithOrders(offer),
  );
}

/// Waits for your orders, so the form can start on the likeliest one.
class _WithOrders extends ConsumerWidget {
  const _WithOrders(this.offer);

  final ProduceOffer offer;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final provider = ordersToSourceProvider((
      product: offer.product,
      unit: offer.unit,
    ));
    final orders = ref.watch(provider);
    // Kept during a refresh, so what was typed stays.
    if (orders.value case final list?) return _Form(offer, list);

    return Scaffold(
      appBar: AppBar(title: Text(l10n.requestProduce)),
      body: switch (orders) {
        AsyncValue(isLoading: false, :final error?) => ErrorState(
          message: AppFailure.from(error).messages(l10n).join('\n'),
          onRetry: () => ref.invalidate(provider),
        ),
        _ => const LoadingRows(count: 2),
      },
    );
  }
}

class _Form extends ConsumerStatefulWidget {
  const _Form(this.offer, this.orders);

  final ProduceOffer offer;
  final List<SellerOrder> orders;

  @override
  ConsumerState<_Form> createState() => _FormState();
}

class _FormState extends ConsumerState<_Form> {
  final _quantity = TextEditingController();
  final _notes = TextEditingController();
  late DateTime _day;

  /// An order's id, or [_ownStock]. Null when there is nothing left to ask for.
  String? _choice;

  /// What has to be filled in before there is anything to send.
  List<String> _missing = const [];

  ProduceOffer get _offer => widget.offer;

  SellerOrder? get _order {
    for (final order in widget.orders) {
      if (order.id == _choice) return order;
    }
    return null;
  }

  List<OfferRequest> get _pending =>
      ref.read(pendingOfferRequestsProvider)[_offer.id] ?? const [];

  /// One request awaiting review for each order, and one for your stock.
  static bool _asked(List<OfferRequest> pending, String choice) => pending.any(
    (request) => choice == _ownStock
        ? request.purpose == OfferRequestPurpose.stock
        : request.orderId == choice,
  );

  @override
  void initState() {
    super.initState();
    _choice = _likeliest();
    _fill();
  }

  /// An order for this product, or else your own stock. An order for something
  /// else is only chosen when nothing else is open.
  String? _likeliest() {
    final product = _offer.product.toLowerCase();
    final open = [
      for (final order in widget.orders)
        if (!_asked(_pending, order.id)) order,
    ];
    for (final order in open) {
      if (order.product.toLowerCase() == product) return order.id;
    }
    if (!_asked(_pending, _ownStock)) return _ownStock;
    return open.firstOrNull?.id;
  }

  /// Starts the quantity and day from what the choice needs.
  void _fill() {
    final order = _order;
    final needed = order?.unassigned;
    _quantity.text = typedNumber(
      needed != null && needed < _offer.available ? needed : _offer.available,
    );
    var day = parseDay(order?.date ?? _offer.availableFrom);
    final from = parseDay(_offer.availableFrom);
    if (day.isBefore(from)) day = from;
    final today = DateUtils.dateOnly(DateTime.now());
    _day = day.isBefore(today) ? today : day;
  }

  bool get _outsideOffer {
    final until = _offer.availableUntil;
    return _day.isBefore(parseDay(_offer.availableFrom)) ||
        (until != null && _day.isAfter(parseDay(until)));
  }

  @override
  void dispose() {
    _quantity.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _send(String choice) async {
    final l10n = AppLocalizations.of(context);
    final quantity = parseDecimal(_quantity.text);
    final missing = [if (quantity == null) l10n.enterRequestQuantity];
    setState(() => _missing = missing);
    if (missing.isNotEmpty) return;

    final messenger = ScaffoldMessenger.of(context);
    FocusScope.of(context).unfocus();
    final notes = _notes.text.trim();
    final sent = await ref
        .read(requestProduceControllerProvider.notifier)
        .send(
          SendOfferRequestRequest(
            offerId: _offer.id,
            orderId: choice == _ownStock ? null : choice,
            quantity: quantity!,
            date: dayToApi(_day),
            notes: notes.isEmpty ? null : notes,
          ),
        );
    if (!sent || !mounted) return;
    messenger.showSnackBar(SnackBar(content: Text(l10n.requestSent)));
    context.pop();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final muted = AppText.small.copyWith(color: context.colors.textMuted);
    final send = ref.watch(requestProduceControllerProvider);
    final pending =
        ref.watch(pendingOfferRequestsProvider)[_offer.id] ?? const [];
    final enabled = !send.busy;
    final choice = _choice;
    String quantity(num value) => format.quantity(value, _offer.unit);

    Widget option(String value, String title, String? detail) =>
        RadioListTile<String>(
          value: value,
          enabled: enabled && !_asked(pending, value),
          contentPadding: EdgeInsets.zero,
          title: Text(title, style: AppText.body),
          subtitle: _asked(pending, value)
              ? Text(l10n.requestAwaitingReview, style: muted)
              : detail == null
              ? null
              : Text(detail, style: muted),
        );

    return ActionScaffold(
      title: l10n.requestProduce,
      actions: [
        if (choice != null)
          AppButton.primary(
            label: l10n.sendRequest,
            busy: send.busy,
            onPressed: () => unawaited(_send(choice)),
          ),
      ],
      children: [
        Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: Space.lg,
          children: [
            FormErrors(
              messages: _missing.isNotEmpty
                  ? _missing
                  : send.failure?.messages(l10n) ?? const [],
            ),
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: Space.xs,
              children: [
                Text(_offer.product, style: AppText.heading),
                Text(
                  l10n.sellerHas(
                    name: sellerName(_offer),
                    quantity: quantity(_offer.available),
                    price: format.unitPrice(_offer.unitPrice, _offer.unit),
                  ),
                  style: muted,
                ),
              ],
            ),
            RadioGroup<String>(
              groupValue: choice,
              onChanged: (value) => setState(() {
                _choice = value;
                _fill();
              }),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(l10n.requestForQuestion, style: AppText.label),
                  for (final order in widget.orders)
                    option(
                      order.id,
                      l10n.orderFor(
                        product: order.product,
                        name: order.buyerName,
                      ),
                      l10n.orderStillOpen(
                        quantity: quantity(order.unassigned),
                        day: format.day(parseDay(order.date)),
                      ),
                    ),
                  option(_ownStock, l10n.myOwnStock, null),
                ],
              ),
            ),
            if (choice == null)
              Text(l10n.withdrawToChange, style: muted)
            else ...[
              NumberField.quantity(
                label: l10n.quantityLabel,
                controller: _quantity,
                unit: _offer.unit,
                enabled: enabled,
              ),
              Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: Space.xs,
                children: [
                  DateField(
                    label: l10n.deliveryDayLabel,
                    value: _day,
                    // Any day: whoever receives the request decides.
                    firstDate: DateTime(_day.year - 1),
                    lastDate: DateTime(_day.year + 3),
                    onChanged: (day) => setState(() => _day = day),
                  ),
                  if (_outsideOffer) Text(l10n.outsideOfferDays, style: muted),
                ],
              ),
              ExpansionTile(
                title: Text(l10n.moreDetails, style: AppText.body),
                tilePadding: EdgeInsets.zero,
                shape: const Border(),
                collapsedShape: const Border(),
                // Keeps what was typed when closed.
                maintainState: true,
                children: [
                  LabeledField(
                    label: l10n.messageLabel,
                    optional: true,
                    child: TextField(
                      controller: _notes,
                      enabled: enabled,
                      maxLength: 500,
                      minLines: 2,
                      maxLines: 5,
                      textCapitalization: TextCapitalization.sentences,
                    ),
                  ),
                ],
              ),
              Text(
                choice == _ownStock
                    ? l10n.sellerReviewsStock(name: sellerName(_offer))
                    : l10n.sellerReviewsOrder(name: sellerName(_offer)),
                style: muted,
              ),
            ],
          ],
        ),
      ],
    );
  }
}
