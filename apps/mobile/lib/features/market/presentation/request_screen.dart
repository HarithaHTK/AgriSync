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
import 'package:agrisync/features/market/application/market_controller.dart';
import 'package:agrisync/features/market/presentation/widgets/need_loader.dart';
import 'package:agrisync/features/market/presentation/widgets/need_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Offering to supply part of a need.
class RequestScreen extends StatelessWidget {
  const RequestScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context) =>
      NeedLoader(id: id, builder: (context, post) => _RequestForm(post));
}

class _RequestForm extends ConsumerStatefulWidget {
  const _RequestForm(this.post);

  final FeedPost post;

  @override
  ConsumerState<_RequestForm> createState() => _RequestFormState();
}

class _RequestFormState extends ConsumerState<_RequestForm> {
  final _quantity = TextEditingController();
  final _price = TextEditingController();
  final _notes = TextEditingController();
  late DateTime _day;
  String? _portionId;

  /// What has to be filled in before there is anything to send.
  List<String> _missing = const [];

  FeedPost get _post => widget.post;

  FeedPostPortion? get _portion {
    for (final portion in _post.portions) {
      if (portion.id == _portionId) return portion;
    }
    return null;
  }

  @override
  void initState() {
    super.initState();
    final pending = ref.read(pendingRequestsProvider)[_post.id] ?? const [];
    for (final portion in _post.portions) {
      if (isOpenPortion(portion, pending)) {
        _portionId = portion.id;
        break;
      }
    }
    _fill();
  }

  /// Starts the quantity and day from the portion, or from the whole post.
  void _fill() {
    final portion = _portion;
    _quantity.text = _plain(portion?.remaining ?? _post.remaining);
    final wanted = parseDay(
      portion?.dueDate ?? _post.dueDate ?? _post.periodStart,
    );
    final today = DateUtils.dateOnly(DateTime.now());
    _day = wanted.isBefore(today) ? today : wanted;
  }

  /// A number as it would be typed: no separators, no trailing ".0".
  static String _plain(num value) =>
      value == value.roundToDouble() ? '${value.round()}' : '$value';

  @override
  void dispose() {
    _quantity.dispose();
    _price.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final l10n = AppLocalizations.of(context);
    final quantity = parseDecimal(_quantity.text);
    final price = parseDecimal(_price.text);
    final missing = [
      if (_post.portions.isNotEmpty && _portionId == null) l10n.choosePortion,
      if (quantity == null) l10n.enterSupplyQuantity,
      if (price == null) l10n.enterPrice,
    ];
    setState(() => _missing = missing);
    if (missing.isNotEmpty) return;

    final messenger = ScaffoldMessenger.of(context);
    FocusScope.of(context).unfocus();
    final notes = _notes.text.trim();
    final sent = await ref
        .read(sendRequestControllerProvider.notifier)
        .send(
          SendSupplyRequestRequest(
            postId: _post.id,
            portionId: _portionId,
            quantity: quantity!,
            unitPrice: price!,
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
    final send = ref.watch(sendRequestControllerProvider);
    final pending = ref.watch(pendingRequestsProvider)[_post.id] ?? const [];
    final enabled = !send.busy;
    final portion = _portion;
    String quantity(num value) => format.quantity(value, _post.unit);

    return ActionScaffold(
      title: l10n.requestToSupply,
      actions: [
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
                Text(_post.product, style: AppText.heading),
                Text(
                  l10n.posterNeeds(
                    name: posterName(_post),
                    quantity: quantity(portion?.remaining ?? _post.remaining),
                    when: portion == null
                        ? neededWhen(context, _post)
                        : format.day(parseDay(portion.dueDate)),
                  ),
                  style: muted,
                ),
              ],
            ),
            if (_post.portions.isNotEmpty)
              RadioGroup<String>(
                groupValue: _portionId,
                onChanged: (id) => setState(() {
                  _portionId = id;
                  _fill();
                }),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(l10n.portionQuestion, style: AppText.label),
                    for (final option in _post.portions)
                      RadioListTile<String>(
                        value: option.id,
                        enabled: enabled && isOpenPortion(option, pending),
                        contentPadding: EdgeInsets.zero,
                        title: Text(
                          format.day(parseDay(option.dueDate)),
                          style: AppText.body,
                        ),
                        subtitle: Text(
                          pending.any((r) => r.portionId == option.id)
                              ? l10n.requestAwaitingReview
                              : l10n.stillNeeded(
                                  quantity: quantity(option.remaining),
                                ),
                          style: muted,
                        ),
                      ),
                  ],
                ),
              ),
            NumberField.quantity(
              label: l10n.quantityLabel,
              controller: _quantity,
              unit: _post.unit,
              enabled: enabled,
            ),
            NumberField.money(
              label: l10n.yourPriceLabel,
              controller: _price,
              unit: l10n.rupeesPerUnit(unit: _post.unit),
              enabled: enabled,
              textInputAction: TextInputAction.done,
            ),
            DateField(
              label: l10n.deliveryDayLabel,
              value: _day,
              // Any day: whoever receives the request decides.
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
              _post.source == FeedPostSource.buyer
                  ? l10n.buyerReviews
                  : l10n.orderOwnerReviews,
              style: muted,
            ),
          ],
        ),
      ],
    );
  }
}
