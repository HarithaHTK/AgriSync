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
import 'package:agrisync/core/widgets/demand_dates.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/labeled_field.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/number_field.dart';
import 'package:agrisync/features/market/application/produce_market_controller.dart';
import 'package:agrisync/features/market/application/request_target.dart';
import 'package:agrisync/features/market/presentation/widgets/market_offer_loader.dart';
import 'package:agrisync/features/market/presentation/widgets/market_offer_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Asking for some of an offer: for one of your demands, one of your orders or
/// your own stock.
class ProduceRequestScreen extends StatelessWidget {
  const ProduceRequestScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context) => MarketOfferLoader(
    id: id,
    builder: (context, offer) => _WithTargets(offer),
  );
}

/// Waits for what it can be for, so the form can start on the likeliest one.
class _WithTargets extends ConsumerWidget {
  const _WithTargets(this.offer);

  final ProduceOffer offer;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final provider = requestTargetsProvider((
      product: offer.product,
      unit: offer.unit,
    ));
    final targets = ref.watch(provider);
    // Kept during a refresh, so what was typed stays.
    if (targets.value case final list?) {
      // Only a buyer can have nothing: a seller always has their own stock.
      if (list.isNotEmpty) return _Form(offer, list);
      return Scaffold(
        appBar: AppBar(title: Text(l10n.requestProduce)),
        body: EmptyState(
          message: l10n.noDemandForOffer(unit: offer.unit),
          actionLabel: l10n.newDemand,
          onAction: () => context.go('/demands/new'),
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(title: Text(l10n.requestProduce)),
      body: switch (targets) {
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
  const _Form(this.offer, this.targets);

  final ProduceOffer offer;
  final List<RequestTarget> targets;

  @override
  ConsumerState<_Form> createState() => _FormState();
}

class _FormState extends ConsumerState<_Form> {
  final _quantity = TextEditingController();
  final _notes = TextEditingController();
  late DateTime _day;

  /// The chosen target's key. Null until one is chosen.
  String? _choice;

  /// What has to be filled in before there is anything to send.
  List<String> _missing = const [];

  ProduceOffer get _offer => widget.offer;

  RequestTarget? get _target {
    for (final target in widget.targets) {
      if (target.key == _choice) return target;
    }
    return null;
  }

  List<OfferRequest> get _pending =>
      ref.read(pendingOfferRequestsProvider)[_offer.id] ?? const [];

  /// One request awaiting review for each thing it can be for.
  static bool _asked(List<OfferRequest> pending, RequestTarget target) =>
      pending.any(target.isFor);

  @override
  void initState() {
    super.initState();
    _choice = _likeliest()?.key;
    _fill();
  }

  /// Something wanting this product, or else your own stock. Something wanting
  /// another product is only chosen for a seller with nothing else open.
  RequestTarget? _likeliest() {
    final product = _offer.product.toLowerCase();
    final open = [
      for (final target in widget.targets)
        if (!_asked(_pending, target)) target,
    ];
    for (final target in open) {
      if (target.product?.toLowerCase() == product) return target;
    }
    for (final target in open) {
      if (target is StockTarget) return target;
    }
    return open.whereType<OrderTarget>().firstOrNull;
  }

  /// Starts the quantity and day from what the choice needs.
  void _fill() {
    final target = _target;
    final needed = target?.needed;
    _quantity.text = typedNumber(
      needed != null && needed < _offer.available ? needed : _offer.available,
    );
    var day = parseDay(target?.day ?? _offer.availableFrom);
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

  Future<void> _send() async {
    final l10n = AppLocalizations.of(context);
    final target = _target;
    final quantity = parseDecimal(_quantity.text);
    final missing = [
      if (target == null) l10n.chooseDemand,
      if (quantity == null) l10n.enterRequestQuantity,
    ];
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
            orderId: target!.orderId,
            demandId: target.demandId,
            portionId: target.portionId,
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
    final target = _target;
    // Nothing left to ask for: each has a request awaiting review.
    final open = widget.targets.any((target) => !_asked(pending, target));
    final forDemand = widget.targets.first is DemandTarget;
    String quantity(num value) => format.quantity(value, _offer.unit);
    String day(String value) => format.day(parseDay(value));

    (String, String?) describe(RequestTarget target) => switch (target) {
      OrderTarget(:final order) => (
        l10n.orderFor(product: order.product, name: order.buyerName),
        l10n.orderStillOpen(
          quantity: quantity(order.unassigned),
          day: day(order.date),
        ),
      ),
      StockTarget() => (l10n.myOwnStock, null),
      DemandTarget(:final demand, :final portion) => (
        demand.product,
        l10n.demandStillNeeds(
          quantity: quantity(target.needed),
          when: portion == null
              ? demandWhen(context, demand)
              : day(portion.dueDate),
        ),
      ),
    };

    Widget option(RequestTarget target) {
      final (title, detail) = describe(target);
      final asked = _asked(pending, target);
      return RadioListTile<String>(
        value: target.key,
        enabled: enabled && !asked,
        contentPadding: EdgeInsets.zero,
        title: Text(title, style: AppText.body),
        subtitle: asked
            ? Text(l10n.requestAwaitingReview, style: muted)
            : detail == null
            ? null
            : Text(detail, style: muted),
      );
    }

    return ActionScaffold(
      title: l10n.requestProduce,
      actions: [
        if (open)
          AppButton.primary(
            label: l10n.sendRequest,
            busy: send.busy,
            onPressed: () => unawaited(_send()),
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
              groupValue: _choice,
              onChanged: (value) => setState(() {
                _choice = value;
                _missing = const [];
                _fill();
              }),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    forDemand
                        ? l10n.whichDemandQuestion
                        : l10n.requestForQuestion,
                    style: AppText.label,
                  ),
                  for (final target in widget.targets) option(target),
                ],
              ),
            ),
            if (!open)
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
              Text(switch (target) {
                OrderTarget() => l10n.sellerReviewsOrder(
                  name: sellerName(_offer),
                ),
                StockTarget() => l10n.sellerReviewsStock(
                  name: sellerName(_offer),
                ),
                _ => l10n.sellerReviewsDemand(name: sellerName(_offer)),
              }, style: muted),
            ],
          ],
        ),
      ],
    );
  }
}
