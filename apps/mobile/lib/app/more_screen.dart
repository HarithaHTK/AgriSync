import 'dart:async';

import 'package:agrisync/app/destinations.dart';
import 'package:agrisync/app/sign_out.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Everything the tabs don't hold, as a plain list.
class MoreScreen extends ConsumerWidget {
  const MoreScreen({required this.items, super.key});

  final List<Destination> items;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final rows = [
      for (final item in items)
        ListRow(
          title: item.label(l10n),
          onTap: () => unawaited(context.push(item.path)),
        ),
      if (kDebugMode)
        ListRow(
          title: 'Widget gallery',
          onTap: () => unawaited(context.push('/gallery')),
        ),
      ListRow(
        title: l10n.signOut,
        onTap: () => unawaited(confirmSignOut(context, ref)),
      ),
    ];
    return Scaffold(
      appBar: AppBar(title: Text(Destination.more.label(l10n))),
      body: ListView.separated(
        itemCount: rows.length,
        separatorBuilder: (context, index) => const Divider(),
        itemBuilder: (context, index) => rows[index],
      ),
    );
  }
}
