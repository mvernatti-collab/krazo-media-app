# Rebuilds public/pt/scorelink/scorelink-relay.html from the source page plus the
# MQTT.js browser bundle (npm pack mqtt@5; MIT). The relay must be a single file
# because it runs from the laptop (file://), not from krazomedia.com.
import sys
src = open("tools/scorelink-relay.src.html").read()
lib = open(sys.argv[1]).read().replace("</script", "<\\/script")
open("public/pt/scorelink/scorelink-relay.html", "w").write(src.replace("<script>/*MQTT_JS*/</script>", "<script>/* MQTT.js (MIT) */\n" + lib + "\n</script>"))
