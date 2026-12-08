import 'dart:async';

import 'package:agrisync/app/destinations.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/widgets/async_list.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/request_status_chip.dart';
import 'package:agrisync/features/requests/application/received_controller.dart';
import 'package:agrisync/features/requests/application/request_entry.dart';
import 'package:agrisync/features/requests/presentation/widgets/request_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Requests others sent you, those waiting for an answer on top.
class ReceivedScreen extends ConsumerStatefulWidget {
  const ReceivedScreen({super.key});

  @override
  ConsumerState<ReceivedScreen> createState() => _ReceivedScreenState();
}

class _ReceivedScreenState extends ConsumerState<ReceivedScreen> {
  @override
  void initState() {
    super.initState();
    // Others send requests, so ask again each time the screen is opened.
    // After this frame: Home may be listening, and can't be rebuilt while
    // this screen is being built.
    unawaited(
      Future.microtask(() {
        if (!mounted) return;
        invalidateReceived(ref.invalidate);
      }),
    );
  }

  Future<Object?> _refresh() {
    invalidateReceived(ref.invalidate);
    return ref.read(receivedRequestsProvider.future);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.navReceived)),
      body: AsyncList<RequestEntry>(
        value: ref.watch(receivedRequestsProvider),
        onRefresh: _refresh,
        empty: EmptyState(
          icon: Destination.received.icon,
          message: l10n.receivedEmpty,
        ),
        itemBuilder: _row,
      ),
    );
  }

  Widget _row(BuildContext context, RequestEntry request) {
    final l10n = AppLocalizations.of(context);
    return ListRow(
      title: request.product,
      // A crop in trouble matters more than the status.
      status:
          cropRisk(l10n, request)?.chip ??
          requestStatusChip(l10n, request.status),
      fact: receivedSummary(context, request),
      lines: [l10n.deliveryOn(day: context.format.day(parseDay(request.date)))],
      onTap: () => unawaited(context.push('/received/${request.id}')),
    );
  }
}
