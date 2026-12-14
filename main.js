Array.prototype.centroid = function () {
    var self = this;

    var sum = self.reduce(function (sum, point) {
            sum.lat += point.lat;
            sum.lng += point.lng;
            return sum;
        }, {
            lat : 0,
            lng : 0
        });

    return {
        "lat" : sum.lat / self.length,
        "lng" : sum.lng / self.length
    };
};

Array.prototype.lerp = function (lerpStepInSeconds) {
    var self = this;

    var result = [];

    self.forEach(function (elem) {
        elem.time = moment(elem.time);
    });

    /**
    from point1 ~ (point2 - 1)
     */
    var lerpBetween = function (point1, point2) {

        var lerp = function (v0, v1, t) {
            return (1 - t) * v0 + t * v1; ;
        };
        var diff = point2.time.diff(point1.time) / 1000;
        var numOfInterpolatePoint = Math.floor(diff / lerpStepInSeconds);

        var lerped = [];
        for (var j = 0; j < numOfInterpolatePoint; j++) {
            var t = j / numOfInterpolatePoint;
            var lerpLat = lerp(point1.lat, point2.lat, t);
            var lerpLng = lerp(point1.lng, point2.lng, t);
            lerped.push({
                "lat" : lerpLat,
                "lng" : lerpLng
            });
        }
        return lerped;
    };

    var expectedCount = Math.floor(self[self.length - 1].time.diff(self[0].time) / lerpStepInSeconds / 1000);
    console.log("Should have ", expectedCount, " points.");

    for (var i = 0; i < self.length - 1; i++) {
        var lerpedPoints = lerpBetween(self[i], self[i + 1]);
        Array.prototype.push.apply(result, lerpedPoints);
    }

    return result;

};

MapTapePlayer = function(map, path, audioSelector) {
    
    var lerpStepInSeconds = 1;
    var points = path.lerp(lerpStepInSeconds);
    var map = map;
    var audio = document.querySelectorAll(audioSelector)[0];
    audio.volume = 0.5;

    // Dolby Digital Plus (E-AC-3) version of the track, played only when the browser can decode it.
    var dolbySrc = audio.getAttribute('data-dolby-src');
    var isDolbySupported = !!dolbySrc && audio.canPlayType('audio/mp4; codecs="ec-3"') !== '';
    var isDolbyEnabled = isDolbySupported;

    // Switch between the Dolby track and the default <source> list, keeping the playback position.
    var switchSource = function() {
        var currentTime = audio.currentTime;
        var wasPlaying = !audio.paused;

        if (isDolbyEnabled) {
            audio.src = dolbySrc;
        } else {
            audio.removeAttribute('src');
        }

        audio.addEventListener('loadedmetadata', function restore() {
            audio.removeEventListener('loadedmetadata', restore);
            audio.currentTime = currentTime;
            if (wasPlaying) {
                play();
            }
        });
        audio.load();
    };

    var play = function() {
        var playPromise = audio.play();
        if (playPromise && playPromise.catch) {
            // Autoplay may be blocked by the browser; user can press play on the controls.
            playPromise.catch(function(e) {
                console.log('Autoplay blocked: ', e);
            });
        }
    };

    if (isDolbyEnabled) {
        audio.src = dolbySrc;
    }
    
    var pointer = new google.maps.Marker({
        position : points[0],
        map: map
    });
    
    var oldCenter = map.getCenter();
    var distanceThresholdInMeter = 30;
    var isOverDistance = function(oldCenter, next) {
        return google.maps.geometry.spherical.computeDistanceBetween(oldCenter, next) > distanceThresholdInMeter;
    };
    
    audio.ontimeupdate = function() {
        var index = Math.floor(audio.currentTime / lerpStepInSeconds);
        var next = new google.maps.LatLng(points[index]);
        
        if (index >= points.length) {
            return;
        }

        if (isOverDistance(oldCenter, next)) {
            map.panTo(next);
            oldCenter = next;
        }
        
        pointer.setPosition(next);
    };

    return {
        play: play,

        pause: function() {
            audio.pause();
        },

        dolby: {
            isSupported: function() {
                return isDolbySupported;
            },

            isEnabled: function() {
                return isDolbyEnabled;
            },

            setEnabled: function(enabled) {
                if (!isDolbySupported || enabled === isDolbyEnabled) {
                    return;
                }
                isDolbyEnabled = enabled;
                switchSource();
            }
        }
    };
    
};

DolbySwitch = function(player, dolbySwitchSelector) {

    var dolbySwitch = document.querySelectorAll(dolbySwitchSelector)[0];
    if (!dolbySwitch || !player.dolby.isSupported()) {
        return;
    }
    dolbySwitch.style.display = 'block';

    var check = dolbySwitch.querySelectorAll('input[type=checkbox]')[0];
    check.checked = player.dolby.isEnabled();
    check.onchange = function(e) {
        player.dolby.setEnabled(e.target.checked);
    };
};

var player;

function init() {

    var center = data.path[0];
    var map = new google.maps.Map(document.getElementById('map'), {
            center : center,
            zoom : data.zoom_level,
            disableDefaultUI: true
    });
    
    player = new MapTapePlayer(map, data.path, 'audio');   
    google.maps.event.addListenerOnce(map, 'idle', function() {
        player.play();
    });

    new DolbySwitch(player, '.switch');
};
