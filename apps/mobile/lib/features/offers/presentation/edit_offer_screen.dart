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
import 'package:agrisync/features/offers/application/offers_controller.dart';
import 'package:agrisync/features/offers/presentation/widgets/offer_loader.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Changing the terms of one of your offers.
class EditOfferScreen extends StatelessWidget {
  const EditOfferScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context) =>
      OfferLoader(id: id, builder: (context, offer) => _EditForm(offer));
}

class _EditForm extends ConsumerStatefulWidget {
  const _EditForm(this.offer);

  final ProduceOffer offer;

  @override
  ConsumerState<_EditForm> createState() => _EditFormState();
}

class _EditFormState extends ConsumerState<_EditForm> {
  // What the form started with, so that only changes are sent.
  late final ProduceOffer _before = widget.offer;
  late final _quantity = TextEditingController(
    text: decimalText(_before.quantity),
  );
  late final _price = TextEditingController(
    text: decimalText(_before.unitPrice),
  );
  late final _location = TextEditingController(text: _before.location);
  late final _notes = TextEditingController(text: _before.notes);
  late DateTime _from = parseDay(_before.availableFrom);
  late DateTime? _until = switch (_before.availableUntil) {
    final until? => parseDay(until),
    null => null,
  };

  /// What has to be filled in before there is anything to send.
  List<String> _missing = const [];

  @override
  void dispose() {
    _quantity.dispose();
    _price.dispose();
    _location.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final l10n = AppLocalizations.of(context);
    final quantity = parseDecimal(_quantity.text);
    final price = parseDecimal(_price.text);
    final missing = [
      if (quantity == null) l10n.enterOfferQuantity,
      if (price == null) l10n.enterPrice,
    ];
    setState(() => _missing = missing);
    if (missing.isNotEmpty) return;
    FocusScope.of(context).unfocus();

    String? changed(TextEditingController field, String? before) {
      final text = field.text.trim();
      return text == (before ?? '') ? null : text;
    }

    final from = dayToApi(_from);
    final until = _until == null ? null : dayToApi(_until!);
    final request = UpdateProduceOfferRequest(
      quantity: quantity == _before.quantity ? null : quantity,
      unitPrice: price == _before.unitPrice ? null : price,
      availableFrom: from == _before.availableFrom ? null : from,
      availableUntil: until == _before.availableUntil ? null : (value: until),
      location: changed(_location, _before.location),
      notes: changed(_notes, _before.notes),
    );
    if (request.toJson().isEmpty) return context.pop();

    final messenger = ScaffoldMessenger.of(context);
    final saved = await ref
        .read(offerUpdateControllerProvider.notifier)
        .save(_before.id, request);
    if (!saved || !mounted) return;
    messenger.showSnackBar(SnackBar(content: Text(l10n.offerSaved)));
    context.pop();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final send = ref.watch(offerUpdateControllerProvider);
    final enabled = !send.busy;
    final muted = AppText.small.copyWith(color: context.colors.textMuted);
    final today = DateUtils.dateOnly(DateTime.now());
    // Wide enough for the days the offer already has.
    final first = [DateTime(today.year - 1), _from].reduce(_earlier);
    final last = DateTime(today.year + 5);

    return ActionScaffold(
      title: l10n.editOffer,
      actions: [
        AppButton.primary(
          label: l10n.saveChanges,
          busy: send.busy,
          onPressed: () => unawaited(_save()),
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
            Text(_before.product, style: AppText.heading),
            // Stock set aside from a lot changes only with the lot.
            if (_before.fromLot case final lot?)
              Text(l10n.offerFromLot(lot: lot.code), style: muted)
            else ...[
              NumberField.quantity(
                label: l10n.quantityOfferedLabel,
                controller: _quantity,
                unit: _before.unit,
                enabled: enabled,
              ),
              if (_before.taken > 0)
                Text(
                  l10n.alreadyTaken(
                    quantity: format.quantity(_before.taken, _before.unit),
                  ),
                  style: muted,
                ),
            ],
            NumberField.money(
              label: l10n.yourPriceLabel,
              controller: _price,
              unit: l10n.rupeesPerUnit(unit: _before.unit),
              enabled: enabled,
              textInputAction: TextInputAction.done,
            ),
            DateField(
              label: l10n.availableFromLabel,
              value: _from,
              firstDate: first,
              lastDate: last,
              onChanged: (day) => setState(() => _from = day),
            ),
            DateField(
              label: l10n.availableUntilLabel,
              optional: true,
              value: _until,
              firstDate: _until == null
                  ? first
                  : [first, _until!].reduce(_earlier),
              lastDate: last,
              onChanged: (day) => setState(() => _until = day),
              onCleared: () => setState(() => _until = null),
            ),
            LabeledField(
              label: l10n.locationLabel,
              optional: true,
              child: TextField(
                controller: _location,
                enabled: enabled,
                maxLength: 100,
                textCapitalization: TextCapitalization.sentences,
                decoration: const InputDecoration(counterText: ''),
              ),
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
    );
  }

  static DateTime _earlier(DateTime a, DateTime b) => a.isBefore(b) ? a : b;
}
