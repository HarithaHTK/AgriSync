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
import 'package:agrisync/core/widgets/request_status_chip.dart';
import 'package:agrisync/core/widgets/section.dart';
import 'package:agrisync/features/requests/application/received_controller.dart';
import 'package:agrisync/features/requests/application/request_entry.dart';
import 'package:agrisync/features/requests/presentation/widgets/reject_sheet.dart';
import 'package:agrisync/features/requests/presentation/widgets/request_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

/// One request you received, with the ways to answer it.
class ReceivedDetailScreen extends ConsumerWidget {
  const ReceivedDetailScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return ItemLoader<RequestEntry>(
      title: l10n.detailRequest,
      items: ref.watch(receivedRequestsProvider),
      matches: (request) => request.id == id,
      builder: (context, request) => _Received(request),
      onRetry: () => invalidateReceived(ref.invalidate),
      goneMessage: l10n.requestGone,
      backLabel: l10n.backToReceived,
      listPath: '/received',
    );
  }
}

class _Received extends ConsumerWidget {
  const _Received(this.request);

  final RequestEntry request;

  Future<void> _accept(BuildContext context, WidgetRef ref) async {
    final l10n = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final controller = ref.read(decideControllerProvider.notifier);
    final format = context.format;
    final confirmed = await showConfirmSheet(
      context,
      title: l10n.acceptTitle,
      facts: [
        l10n.acceptFact(
          quantity: format.quantity(request.quantity, request.unit),
          product: request.product,
          name: request.requesterName,
          price: format.unitPrice(request.unitPrice, request.unit),
          day: format.day(parseDay(request.date)),
        ),
        acceptResult(l10n, request),
      ],
      confirmLabel: l10n.acceptRequest,
    );
    if (!confirmed) return;

    var outcome = await controller.accept(request);
    if (outcome case DecideNeedsConfirmation(:final question)) {
      if (!context.mounted) return;
      final anyway = await showConfirmSheet(
        context,
        title: l10n.acceptOverTitle,
        facts: question.messages(l10n),
        confirmLabel: l10n.acceptAnyway,
      );
      if (!anyway) return;
      outcome = await controller.accept(request, force: true);
    }
    if (outcome is Decided) {
      messenger.showSnackBar(SnackBar(content: Text(l10n.requestAcceptedDone)));
    }
  }

  Future<void> _reject(BuildContext context, WidgetRef ref) async {
    final l10n = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final controller = ref.read(decideControllerProvider.notifier);
    final answer = await showRejectSheet(
      context,
      fact: l10n.rejectFact(
        name: request.requesterName,
        quantity: context.format.quantity(request.quantity, request.unit),
        product: request.product,
      ),
    );
    if (answer == null) return;
    final outcome = await controller.reject(
      request,
      answer.isEmpty ? null : answer,
    );
    if (outcome is Decided) {
      messenger.showSnackBar(SnackBar(content: Text(l10n.requestRejectedDone)));
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final send = ref.watch(decideControllerProvider);
    final risk = cropRisk(l10n, request);
    final note = receivedNote(l10n, request);
    final muted = AppText.body.copyWith(color: context.colors.textMuted);

    return ActionScaffold(
      title: l10n.detailRequest,
      actions: [
        if (request.isPending) ...[
          AppButton.primary(
            label: l10n.acceptRequest,
            busy: send.busy,
            onPressed: () => unawaited(_accept(context, ref)),
          ),
          AppButton.danger(
            label: l10n.rejectRequest,
            onPressed: send.busy
                ? null
                : () => unawaited(_reject(context, ref)),
          ),
        ],
      ],
      children: [
        if (send.failure case final failure?)
          Padding(
            padding: const EdgeInsets.only(bottom: Space.lg),
            child: FormErrors(messages: failure.messages(l10n)),
          ),
        DetailHeader(
          title: request.product,
          figure: receivedSummary(context, request),
          status: [requestStatusChip(l10n, request.status), ?risk?.chip],
        ),
        if (risk != null) ...[
          const SizedBox(height: Space.md),
          Text(risk.explanation, style: AppText.body),
        ],
        if (request.isPending && request.overLimit) ...[
          const SizedBox(height: Space.md),
          Text(overLimitWarning(l10n, request), style: AppText.body),
        ],
        const SizedBox(height: Space.lg),
        FactPanel(
          children: [
            DetailRow(label: l10n.fromLabel, value: request.requesterName),
            DetailRow(
              label: l10n.deliveryDayLabel,
              value: format.day(parseDay(request.date)),
            ),
            if (request.portionDueDate case final due?)
              DetailRow(
                label: l10n.portionDueLabel,
                value: format.day(parseDay(due)),
              ),
            DetailRow(
              label: l10n.receivedLabel,
              value: format.timestamp(request.createdAt),
            ),
          ],
        ),
        if (request.notes case final notes? when notes.isNotEmpty)
          Section(
            title: l10n.theirMessageLabel,
            children: [Text(notes, style: AppText.body)],
          ),
        if (request.rejectReason case final reason? when reason.isNotEmpty)
          Section(
            title: l10n.reasonLabel,
            children: [Text(reason, style: AppText.body)],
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
