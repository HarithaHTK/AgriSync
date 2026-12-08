import 'dart:async';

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
import 'package:agrisync/core/widgets/item_loader.dart';
import 'package:agrisync/core/widgets/number_field.dart';
import 'package:agrisync/features/stock/application/incoming_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// A buyer recording that a supply arrived.
class BuyerReceiveScreen extends ConsumerWidget {
  const BuyerReceiveScreen({required this.id, super.key});

  /// The supply's id.
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return ItemLoader<IncomingSupply>(
      title: l10n.receiveSupply,
      items: ref.watch(deliveriesProvider),
      matches: (delivery) => delivery.id == id,
      builder: (context, delivery) => _ReceiveForm(delivery),
      onRetry: () => ref.invalidate(deliveriesProvider),
      goneMessage: l10n.incomingGone,
      backLabel: l10n.backToStocks,
      listPath: '/stocks',
    );
  }
}

class _ReceiveForm extends ConsumerStatefulWidget {
  const _ReceiveForm(this.delivery);

  final IncomingSupply delivery;

  @override
  ConsumerState<_ReceiveForm> createState() => _ReceiveFormState();
}

class _ReceiveFormState extends ConsumerState<_ReceiveForm> {
  final _price = TextEditingController();
  final _today = DateUtils.dateOnly(DateTime.now());
  late DateTime _day = _today;

  /// What has to be filled in before there is anything to send.
  List<String> _missing = const [];

  IncomingSupply get _delivery => widget.delivery;

  /// A supply can't be marked supplied without a price.
  bool get _needsPrice => _delivery.unitPrice == null;

  @override
  void dispose() {
    _price.dispose();
    super.dispose();
  }

  Future<void> _receive() async {
    final l10n = AppLocalizations.of(context);
    final price = parseDecimal(_price.text);
    final missing = [if (_needsPrice && price == null) l10n.enterPricePaid];
    setState(() => _missing = missing);
    if (missing.isNotEmpty) return;
    FocusScope.of(context).unfocus();

    final messenger = ScaffoldMessenger.of(context);
    final router = GoRouter.of(context);
    final received = await ref
        .read(buyerReceiveControllerProvider.notifier)
        .receive(
          _delivery.id,
          UpdateSupplyStatusRequest(
            status: SupplyStatus.supplied,
            date: dayToApi(_day),
            unitPrice: _needsPrice ? price : null,
          ),
        );
    if (received == null || !mounted) return;

    final lot = received.lot;
    messenger.showSnackBar(
      SnackBar(
        content: Text(
          lot == null
              ? l10n.receivedCheckStocks
              : l10n.receivedAsLot(code: lot.code),
        ),
      ),
    );
    // The new lot waits for its quality check, so that comes next.
    if (lot == null) {
      router.pop();
    } else {
      unawaited(router.pushReplacement('/stocks/${lot.id}/inspect'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final send = ref.watch(buyerReceiveControllerProvider);
    final muted = AppText.small.copyWith(color: context.colors.textMuted);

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
                Text(_delivery.product, style: AppText.heading),
                Text(
                  l10n.quantityFrom(
                    quantity: format.quantity(
                      _delivery.quantity,
                      _delivery.unit,
                    ),
                    name: _delivery.supplierName,
                  ),
                  style: AppText.body,
                ),
                Text(
                  l10n.expectedOn(day: format.day(parseDay(_delivery.date))),
                  style: muted,
                ),
                if (_delivery.unitPrice case final price?)
                  Text(
                    l10n.youPayPrice(
                      price: format.unitPrice(price, _delivery.unit),
                    ),
                    style: muted,
                  ),
                if (_delivery.notes case final notes? when notes.isNotEmpty)
                  Text(notes, style: muted),
              ],
            ),
            DateField(
              label: l10n.arrivedOnLabel,
              value: _day,
              firstDate: DateTime(_today.year - 1),
              lastDate: _today,
              onChanged: (day) => setState(() => _day = day),
            ),
            if (_needsPrice)
              NumberField.money(
                label: l10n.pricePaidLabel,
                controller: _price,
                unit: l10n.rupeesPerUnit(unit: _delivery.unit),
                enabled: !send.busy,
                textInputAction: TextInputAction.done,
              ),
            Text(l10n.buyerReceiveFact, style: muted),
          ],
        ),
      ],
    );
  }
}
