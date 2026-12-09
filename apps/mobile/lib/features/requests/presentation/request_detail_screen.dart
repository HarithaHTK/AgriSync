import 'dart:async';

import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/action_scaffold.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/confirm_sheet.dart';
import 'package:agrisync/core/widgets/detail_header.dart';
import 'package:agrisync/core/widgets/detail_row.dart';
import 'package:agrisync/core/widgets/fact_panel.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/item_loader.dart';
import 'package:agrisync/core/widgets/piece_status_chip.dart';
import 'package:agrisync/core/widgets/request_status_chip.dart';
import 'package:agrisync/core/widgets/section.dart';
import 'package:agrisync/features/requests/application/request_entry.dart';
import 'package:agrisync/features/requests/application/requests_controller.dart';
import 'package:agrisync/features/requests/presentation/widgets/request_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

/// One of your requests, with the way to withdraw it.
class RequestDetailScreen extends ConsumerWidget {
  const RequestDetailScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return ItemLoader<RequestEntry>(
      title: l10n.detailRequest,
      items: ref.watch(myRequestsProvider),
      matches: (request) => request.id == id,
      builder: (context, request) => _Request(request),
      onRetry: () => ref
        ..invalidate(mySupplyRequestsProvider)
        ..invalidate(myOfferRequestsProvider),
      goneMessage: l10n.requestGone,
      backLabel: l10n.backToRequests,
      listPath: '/requests',
    );
  }
}

class _Request extends ConsumerWidget {
  const _Request(this.request);

  final RequestEntry request;

  Future<void> _withdraw(BuildContext context, WidgetRef ref) async {
    final l10n = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final controller = ref.read(withdrawControllerProvider.notifier);
    final format = context.format;
    final day = format.day(parseDay(request.date));
    final quantity = format.quantity(request.quantity, request.unit);
    final price = format.unitPrice(request.unitPrice, request.unit);
    final confirmed = await showConfirmSheet(
      context,
      title: l10n.withdrawTitle,
      facts: [
        switch (request) {
          SupplyEntry() => l10n.withdrawSupplyFact(
            quantity: quantity,
            product: request.product,
            name: request.otherName,
            price: price,
            day: day,
          ),
          OfferEntry() => l10n.withdrawOfferFact(
            quantity: quantity,
            product: request.product,
            name: request.otherName,
            price: price,
            day: day,
          ),
        },
      ],
      confirmLabel: l10n.withdrawRequest,
      danger: true,
    );
    if (!confirmed) return;
    if (!await controller.withdraw(request)) return;
    messenger.showSnackBar(SnackBar(content: Text(l10n.requestWithdrawnDone)));
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final send = ref.watch(withdrawControllerProvider);
    final risk = cropRisk(l10n, request);
    final note = statusNote(l10n, request);
    final supplying = request is SupplyEntry;
    final muted = AppText.body.copyWith(color: context.colors.textMuted);

    return ActionScaffold(
      title: l10n.detailRequest,
      actions: [
        if (request.isPending)
          AppButton.danger(
            label: l10n.withdrawRequest,
            busy: send.busy,
            onPressed: () => unawaited(_withdraw(context, ref)),
          ),
      ],
      children: [
        if (send.failure case final failure?)
          Padding(
            padding: const EdgeInsets.only(bottom: Space.lg),
            child: FormErrors(messages: failure.messages(l10n)),
          ),
        DetailHeader(
          title: request.product,
          figure: supplying
              ? l10n.youSupply(amount: requestAmount(context, request))
              : l10n.youBuy(amount: requestAmount(context, request)),
          status: [requestStatusChip(l10n, request.status), ?risk?.chip],
        ),
        if (risk != null) ...[
          const SizedBox(height: Space.md),
          Text(risk.explanation, style: AppText.body),
        ],
        const SizedBox(height: Space.lg),
        FactPanel(
          children: [
            DetailRow(
              label: supplying ? l10n.toLabel : l10n.fromLabel,
              value: request.otherName,
            ),
            DetailRow(
              label: l10n.deliveryDayLabel,
              value: format.day(parseDay(request.date)),
            ),
            if (request.portionDueDate case final due?)
              DetailRow(
                label: l10n.portionDueLabel,
                value: format.day(parseDay(due)),
              ),
            if (request.pieceStatus case final status?)
              DetailRow(
                label: l10n.onTheOrderLabel,
                value: pieceStatusLabel(l10n, status),
              ),
            DetailRow(
              label: l10n.sentLabel,
              value: format.timestamp(request.createdAt),
            ),
          ],
        ),
        if (request.rejectReason case final reason? when reason.isNotEmpty)
          Section(
            title: l10n.reasonLabel,
            children: [Text(reason, style: AppText.body)],
          ),
        if (request.notes case final notes? when notes.isNotEmpty)
          Section(
            title: l10n.yourMessageLabel,
            children: [Text(notes, style: AppText.body)],
          ),
        if (note != null)
          Padding(
            padding: const EdgeInsets.only(top: Space.xl),
            child: Text(note, style: muted),
          ),
      ],
    );
  }
}
