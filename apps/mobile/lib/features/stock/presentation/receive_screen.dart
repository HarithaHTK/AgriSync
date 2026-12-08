import 'dart:async';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/format/parse_decimal.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/action_scaffold.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/item_loader.dart';
import 'package:agrisync/core/widgets/number_field.dart';
import 'package:agrisync/features/stock/application/incoming_controller.dart';
import 'package:agrisync/features/stock/presentation/buyer_receive_screen.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Taking in one delivery: into stock, or straight on to an order's buyer.
class ReceiveScreen extends ConsumerWidget {
  const ReceiveScreen({required this.id, super.key});

  /// The incoming item's id.
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // A buyer's deliveries are supplies on their demands.
    final role = ref.watch(sessionProvider).value?.role;
    if (role == Role.buyer) return BuyerReceiveScreen(id: id);

    final l10n = AppLocalizations.of(context);
    return ItemLoader<SellerIncoming>(
      title: l10n.receiveSupply,
      items: ref.watch(incomingProvider),
      // A crop is harvested on its own screen.
      matches: (item) =>
          item.id == id && item.kind != SellerIncomingKind.produce,
      builder: (context, item) => _ReceiveForm(item),
      onRetry: () => ref.invalidate(incomingProvider),
      goneMessage: l10n.incomingGone,
      backLabel: l10n.backToStocks,
      listPath: '/stocks',
    );
  }
}

class _ReceiveForm extends ConsumerStatefulWidget {
  const _ReceiveForm(this.item);

  final SellerIncoming item;

  @override
  ConsumerState<_ReceiveForm> createState() => _ReceiveFormState();
}

class _ReceiveFormState extends ConsumerState<_ReceiveForm> {
  late final _quantity = TextEditingController(
    text: decimalText(widget.item.quantity),
  );
  final _price = TextEditingController();
  ReceiveStockRequestMode _mode = ReceiveStockRequestMode.stock;

  /// What has to be filled in before there is anything to send.
  List<String> _missing = const [];

  SellerIncoming get _item => widget.item;

  bool get _intoStock => _mode == ReceiveStockRequestMode.stock;

  /// A supply on a stock demand can't be marked supplied without a price.
  bool get _needsPrice =>
      _item.kind == SellerIncomingKind.supply && _item.unitPrice == null;

  @override
  void dispose() {
    _quantity.dispose();
    _price.dispose();
    super.dispose();
  }

  Future<void> _receive() async {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final quantity = parseDecimal(_quantity.text);
    final price = parseDecimal(_price.text);
    final missing = [
      if (_intoStock && (quantity == null || quantity <= 0)) l10n.enterArrived,
      if (_needsPrice && price == null) l10n.enterPricePaid,
    ];
    setState(() => _missing = missing);
    if (missing.isNotEmpty) return;
    FocusScope.of(context).unfocus();

    final messenger = ScaffoldMessenger.of(context);
    final router = GoRouter.of(context);
    final result = await ref
        .read(receiveControllerProvider.notifier)
        .receive(
          ReceiveStockRequest(
            kind: ReceiveStockRequestKind.fromJson(_item.kind.toJson()),
            id: _item.id,
            mode: _mode,
            // Left out when all of it came, as the server then takes that.
            quantity: _intoStock && quantity != _item.quantity
                ? quantity
                : null,
            unitPrice: _needsPrice ? price : null,
          ),
        );
    if (result == null || !mounted) return;

    final code = result.lotCode;
    final buyer = _item.orderBuyer;
    messenger.showSnackBar(
      SnackBar(
        content: Text(
          code == null
              ? l10n.receivedDirectDone
              : buyer != null && result.assigned > 0
              ? l10n.receivedForOrder(
                  code: code,
                  quantity: format.quantity(result.assigned, _item.unit),
                  name: buyer,
                )
              : l10n.receivedAsLot(code: code),
        ),
      ),
    );
    // A new lot waits for its quality check, so that comes next.
    if (result.lotId case final lotId?) {
      unawaited(router.pushReplacement('/stocks/$lotId/inspect'));
    } else {
      router.pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final send = ref.watch(receiveControllerProvider);
    final enabled = !send.busy;
    final muted = AppText.small.copyWith(color: context.colors.textMuted);
    final day = format.day(parseDay(_item.date));
    final buyer = _item.orderBuyer;

    return ActionScaffold(
      title: l10n.receiveSupply,
      actions: [
        AppButton.primary(
          label: l10n.receiveSupply,
          busy: send.busy,
          onPressed: () => unawaited(_receive()),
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
                Text(_item.product, style: AppText.heading),
                Text(
                  l10n.quantityFrom(
                    quantity: format.quantity(_item.quantity, _item.unit),
                    name: _item.supplierName,
                  ),
                  style: muted,
                ),
                Text(
                  buyer == null
                      ? l10n.dueForStock(day: day)
                      : l10n.dueForOrder(day: day, name: buyer),
                  style: muted,
                ),
                if (_item.unitPrice case final price?)
                  Text(
                    l10n.youPayPrice(
                      price: format.unitPrice(price, _item.unit),
                    ),
                    style: muted,
                  ),
              ],
            ),
            // Only an order's supply has somewhere else to go.
            if (_item.kind == SellerIncomingKind.piece)
              RadioGroup<ReceiveStockRequestMode>(
                groupValue: _mode,
                onChanged: (mode) => setState(() => _mode = mode ?? _mode),
                child: Column(
                  children: [
                    for (final (value, label) in [
                      (ReceiveStockRequestMode.stock, l10n.receiveIntoStock),
                      (ReceiveStockRequestMode.direct, l10n.receiveDirect),
                    ])
                      RadioListTile<ReceiveStockRequestMode>(
                        value: value,
                        enabled: enabled,
                        contentPadding: EdgeInsets.zero,
                        title: Text(label, style: AppText.body),
                      ),
                  ],
                ),
              ),
            if (_intoStock)
              NumberField.quantity(
                label: l10n.arrivedLabel,
                controller: _quantity,
                unit: _item.unit,
                enabled: enabled,
                textInputAction: _needsPrice
                    ? TextInputAction.next
                    : TextInputAction.done,
              ),
            if (_needsPrice)
              NumberField.money(
                label: l10n.pricePaidLabel,
                controller: _price,
                unit: l10n.rupeesPerUnit(unit: _item.unit),
                enabled: enabled,
                textInputAction: TextInputAction.done,
              ),
            Text(
              !_intoStock
                  ? l10n.receiveDirectFact(name: buyer ?? '')
                  : buyer == null
                  ? l10n.receiveStockFact
                  : l10n.receiveOrderStockFact,
              style: muted,
            ),
          ],
        ),
      ],
    );
  }
}
