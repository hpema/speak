<script setup>
// The Speak page. The practice app itself is plain JavaScript in ./app (moved from
// the local page with few changes); this component only gives it a place to draw
// and tells desk the page's title. Desk keeps the island mounted after you leave
// the page, so the app stops talking and lets go of the microphone by itself.
import { onBeforeUnmount, onMounted, ref } from "vue";
import { useHost } from "@framework/ui/island";
import { startSpeak } from "./app/main.js";

defineProps({
	route: { type: Array, default: () => [] },
	query: { type: Object, default: () => ({}) },
});
const emit = defineEmits(["title", "actions"]);
const host = useHost();
const el = ref(null);
let app = null;

onMounted(() => {
	emit("title", "Speak");
	// An href would open a new tab; a page inside desk goes through the host instead.
	const go = (route) => (host.navigate ? host.navigate(route) : window.frappe.set_route(route));
	emit("actions", [
		{ label: "Settings and recorded voices", icon: "settings", onClick: () => go("speak-settings") },
	]);
	app = startSpeak(el.value, { user: host.user });
});
onBeforeUnmount(() => app && app.destroy());
</script>

<template>
	<div ref="el" class="h-full"></div>
</template>
