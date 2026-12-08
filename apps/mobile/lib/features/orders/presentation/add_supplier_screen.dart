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
import 'package:agrisync/core/widgets/labeled_field.dart';
import 'package:agrisync/core/widgets/number_field.dart';
import 'package:agrisync/features/orders/application/orders_controller.dart';
import 'package:agrisync/features/orders/presentation/widgets/order_loader.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Part of an order that will come from a supplier you arranged it with.
class AddSupplierScreen extends StatelessWidget {
  const AddSupplierScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context) =>
      OrderLoader(id: id, builder: (context, order) => _Form(order));
}

class _Form extends ConsumerStatefulWidget {
  const _Form(this.order);

  final SellerOrder order;

  @override
  ConsumerState<_Form> createState() => _FormState();
}

class _FormState extends ConsumerState<_Form> {
  final _name = TextEditingController();
  final _quantity = TextEditingController();
  final _phone = TextEditingController();
  final _price = TextEditingController();
  final _notes = TextEditingController();
  late DateTime _day;

  /// What has to be filled in before there is anything to send.
  List<String> _missing = const [];

  /// So a refusal of something else on the order isn't shown here.
  bool _sent = false;

  SellerOrder get _order => widget.order;

  @override
  void initState() {
    super.initState();
    if (_order.unassigned > 0) {
      _quantity.text = typedNumber(_order.unassigned);
    }
    // Collected by the delivery day, or today if that has passed.
    final due = parseDay(_order.date);
    final today = DateUtils.dateOnly(DateTime.now());
    _day = due.isBefore(today) ? today : due;
  }

  @override
  void dispose() {
    _name.dispose();
    _quantity.dispose();
    _phone.dispose();
    _price.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _add() async {
    final l10n = AppLocalizations.of(context);
    final name = _name.text.trim();
    final quantity = parseDecimal(_quantity.text);
    final missing = [
      if (name.isEmpty) l10n.enterSupplierName,
      if (quantity == null) l10n.enterPieceQuantity,
    ];
    setState(() => _missing = missing);
    if (missing.isNotEmpty) return;

    final messenger = ScaffoldMessenger.of(context);
    FocusScope.of(context).unfocus();
    // Left out when empty: the API takes these wrapped, as they can be cleared.
    ({String value})? typed(TextEditingController field) {
      final text = field.text.trim();
      return text.isEmpty ? null : (value: text);
    }

    final price = parseDecimal(_price.text);
    _sent = true;
    final added = await ref
        .read(orderControllerProvider.notifier)
        .addSupplier(
          _order.id,
          CreateOrderPieceRequest(
            supplierName: name,
            supplierPhone: typed(_phone),
            quantity: quantity!,
            unitPrice: price == null ? null : (value: price),
            date: dayToApi(_day),
            notes: typed(_notes),
          ),
        );
    if (!added || !mounted) return;
    messenger.showSnackBar(SnackBar(content: Text(l10n.supplierAdded)));
    context.pop();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final muted = AppText.small.copyWith(color: context.colors.textMuted);
    final send = ref.watch(orderControllerProvider);
    final enabled = !send.busy;

    return ActionScaffold(
      title: l10n.addSupplier,
      actions: [
        AppButton.primary(
          label: l10n.addSupplier,
          busy: send.busy,
          onPressed: () => unawaited(_add()),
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
                  : (_sent ? send.failure?.messages(l10n) : null) ?? const [],
            ),
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: Space.xs,
              children: [
                Text(_order.product, style: AppText.heading),
                Text(
                  l10n.orderStillOpen(
                    quantity: format.quantity(_order.unassigned, _order.unit),
                    day: format.day(parseDay(_order.date)),
                  ),
                  style: muted,
                ),
              ],
            ),
            LabeledField(
              label: l10n.supplierNameLabel,
              child: TextField(
                controller: _name,
                enabled: enabled,
                maxLength: 100,
                textCapitalization: TextCapitalization.words,
                textInputAction: TextInputAction.next,
                decoration: const InputDecoration(counterText: ''),
              ),
            ),
            NumberField.quantity(
              label: l10n.quantityLabel,
              controller: _quantity,
              unit: _order.unit,
              enabled: enabled,
              textInputAction: TextInputAction.done,
            ),
            DateField(
              label: l10n.pickupDayLabel,
              value: _day,
              firstDate: DateTime(_day.year - 1),
              lastDate: DateTime(_day.year + 3),
              onChanged: (day) => setState(() => _day = day),
            ),
            ExpansionTile(
              title: Text(l10n.moreDetails, style: AppText.body),
              tilePadding: EdgeInsets.zero,
              shape: const Border(),
              collapsedShape: const Border(),
              // Keeps what was typed when closed.
              maintainState: true,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: Space.lg,
                  children: [
                    LabeledField(
                      label: l10n.phoneLabel,
                      optional: true,
                      child: TextField(
                        controller: _phone,
                        enabled: enabled,
                        maxLength: 30,
                        keyboardType: TextInputType.phone,
                        decoration: const InputDecoration(counterText: ''),
                      ),
                    ),
                    NumberField.money(
                      label: l10n.youPayLabel,
                      controller: _price,
                      unit: l10n.rupeesPerUnit(unit: _order.unit),
                      enabled: enabled,
                      optional: true,
                    ),
                    LabeledField(
                      label: l10n.notesLabel,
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
              ],
            ),
          ],
        ),
      ],
    );
  }
}
